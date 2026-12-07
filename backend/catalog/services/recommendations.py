"""Relacionados, prateleiras da home e candidatos do onboarding.

Calculados no banco sobre o acervo inteiro; o frontend só exibe o resultado. Só
entram tipos que fazem sentido recomendar (livros, e-books, audiolivros e TCCs) e
que dá para ler: ficam de fora os títulos com todos os exemplares indisponíveis e
os sem exemplar nem link. Em empates, vêm primeiro os livros com capa e os com
mais exemplares.
"""

from __future__ import annotations

import math
import random
from collections.abc import Sequence
from dataclasses import dataclass, field
from itertools import zip_longest
from typing import Literal

from django.db import connection
from django.db.models import (
    Case,
    Count,
    Exists,
    F,
    FloatField,
    IntegerField,
    OuterRef,
    QuerySet,
    Subquery,
    Value,
    When,
)
from django.db.models.functions import Coalesce

from catalog.models import Book, BookAuthor, CopyStatus, Course, LiteraryGenre
from catalog.services.books import DOCUMENT_TYPES

ShelfKind = Literal["yourGenres", "forYou", "fromYourBooks"]
RECOMMENDABLE_TYPES = tuple(DOCUMENT_TYPES[key] for key in ("book", "ebook", "audiobook", "thesis"))
SHELF_SIZE = 12
MIN_SHELF_SIZE = 3
# Títulos escolhidos que alimentam a prateleira de parecidos: até 3 por gênero e
# até 3 de curso ou área (todos os do onboarding).
MAX_SIMILAR_SEEDS = 6
# O sorteio da home escolhe a ordem entre os melhores candidatos de cada prateleira.
SHUFFLE_WINDOW = 40
# Candidatos lidos por prateleira, com folga para os que já estão mais acima na página.
SHELF_CANDIDATES = 160
# Candidatos avaliados por afinidade antes de cortar nas prateleiras.
MAX_AFFINITY_CANDIDATES = 200
# Onboarding: o mural sorteia entre uma janela maior que a das prateleiras, para
# não repetir os mesmos títulos a cada "ver outras sugestões". O limite por autor
# evita que um autor prolífico ocupe a parede inteira.
ONBOARDING_MIN_WINDOW = 120
ONBOARDING_MAX_WINDOW = 320
MAX_ONBOARDING_AUTHOR_BOOKS = 2
# Livros já mostrados que o mural pode pedir para não voltar: cobre ~20 lotes de
# 12 títulos por parede. Com 60 (5 lotes) o começo do histórico saía da lista e os
# mesmos livros voltavam em poucas trocas. Vai na URL, então não cresce sem limite.
MAX_ONBOARDING_EXCLUDED = 240
# Semelhantes apresentados a partir de um título escolhido no onboarding.
ONBOARDING_SIMILAR_PICKS = 2
ONBOARDING_SIMILAR_WINDOW = 40


@dataclass(frozen=True)
class Profile:
    """Preferências do visitante. Os ids não precisam existir no banco: os
    desconhecidos são ignorados."""

    area_ids: tuple[str, ...] = ()
    course_ids: tuple[str, ...] = ()
    seed_book_ids: tuple[str, ...] = ()
    genre_ids: tuple[str, ...] = ()


@dataclass
class Shelf:
    id: str
    kind: ShelfKind
    #: Completa o título quando o tipo exige; nenhuma das prateleiras atuais usa.
    subject: str | None
    book_ids: list[str] = field(default_factory=list)


@dataclass(frozen=True)
class Related:
    same_author: tuple[str, list[str]] | None
    related_ids: list[str]


def recommendable() -> QuerySet[Book]:
    """Livros ativos dos tipos que entram nas recomendações e que dá para ler.

    Saem os títulos com todos os exemplares indisponíveis (no PHL, extraviados ou
    fora de circulação) e os sem exemplar que também não têm link, como e-books e
    TCCs em PDF têm. Emprestados e de consulta local continuam: voltam ou podem ser
    lidos na biblioteca.
    """
    return (Book.objects.filter(is_active=True, document_type__in=RECOMMENDABLE_TYPES)
            .exclude(copy_status=CopyStatus.UNAVAILABLE)
            .exclude(copy_status=CopyStatus.NO_COPIES, links=[]))


def _tie_breakers() -> list[object]:
    has_cover = Case(When(cover_url="", then=Value(0)), default=Value(1), output_field=IntegerField())
    return [has_cover.desc(), F("copies_total").desc(nulls_last=True), "id"]


# ---- afinidade entre livros
def affinity_ranking(book: Book, *, min_score: int = 1, limit: int = MAX_AFFINITY_CANDIDATES) -> list[tuple[str, int]]:
    """Livros parecidos com `book`, do mais ao menos parecido.

    Pontos: cada autor em comum 3, cada assunto em comum 2, algum gênero em comum 1,
    mesma área 1. Só entram livros com autor ou assunto em comum; o próprio livro
    fica de fora.

    Returns:
        (id, pontos) dos livros com pontuação acima de `min_score`.
    """
    book_author, book_table = BookAuthor._meta.db_table, Book._meta.db_table
    book_subject, book_genre = Book.subjects.through._meta.db_table, Book.genres.through._meta.db_table
    types = ", ".join(["%s"] * len(RECOMMENDABLE_TYPES))
    with connection.cursor() as cursor:
        cursor.execute(f"""
            WITH shared AS (
                SELECT ba.book_id, 3 AS points FROM {book_author} ba
                 WHERE ba.author_id IN (SELECT author_id FROM {book_author} WHERE book_id = %s)
                UNION ALL
                SELECT bs.book_id, 2 FROM {book_subject} bs
                 WHERE bs.subject_id IN (SELECT subject_id FROM {book_subject} WHERE book_id = %s)
            ), scored AS (
                SELECT book_id, sum(points) AS points FROM shared WHERE book_id <> %s GROUP BY book_id
            )
            SELECT b.id,
                   s.points
                   + CASE WHEN EXISTS (SELECT 1 FROM {book_genre} g WHERE g.book_id = b.id AND g.literarygenre_id IN
                         (SELECT literarygenre_id FROM {book_genre} WHERE book_id = %s)) THEN 1 ELSE 0 END
                   + CASE WHEN b.area_id IS NOT NULL AND b.area_id = %s THEN 1 ELSE 0 END AS score
              FROM scored s JOIN {book_table} b ON b.id = s.book_id
             WHERE b.is_active AND b.document_type IN ({types})
               AND b.copy_status <> %s AND NOT (b.copy_status = %s AND b.links = '[]')
             ORDER BY score DESC, b.cover_url = '', b.copies_total IS NULL, b.copies_total DESC, b.id
        """, [book.id, book.id, book.id, book.id, book.area_id, *RECOMMENDABLE_TYPES,
              CopyStatus.UNAVAILABLE, CopyStatus.NO_COPIES])
        ranking = [(row[0], int(row[1])) for row in cursor.fetchall()]
    return [(book_id, score) for book_id, score in ranking if score > min_score][:limit]


def related(book: Book) -> Related:
    """Prateleiras de relacionados de um livro: outros livros do primeiro autor que
    tenha ao menos dois entre os parecidos, e os demais por afinidade."""
    ranked = [book_id for book_id, _ in affinity_ranking(book, min_score=0)]
    authors = list(BookAuthor.objects.filter(book=book).order_by("position").select_related("author"))
    books_by_author: dict[int, list[str]] = {}
    for link in BookAuthor.objects.filter(book_id__in=ranked, author_id__in=[a.author_id for a in authors]):
        books_by_author.setdefault(link.author_id, []).append(link.book_id)
    same_author = None
    author_books: set[str] = set()
    for link in authors:
        others = set(books_by_author.get(link.author_id, []))
        if len(others) >= 2:
            author_books = others
            same_author = (link.author.name, [book_id for book_id in ranked if book_id in others][:SHELF_SIZE])
            break
    return Related(same_author, [book_id for book_id in ranked if book_id not in author_books][:SHELF_SIZE])


# ---- home
def _profile_score(queryset: QuerySet[Book], profile: Profile, seed_subject_ids: Sequence[int]) -> QuerySet[Book]:
    """Anota `score`: curso 4, área 2, gênero 1,5 e 1 por assunto em comum com os escolhidos."""
    courses = Book.courses.through.objects.filter(book_id=OuterRef("pk"), course_id__in=profile.course_ids)
    genres = Book.genres.through.objects.filter(book_id=OuterRef("pk"), literarygenre_id__in=profile.genre_ids)
    shared_subjects = (Book.subjects.through.objects
                       .filter(book_id=OuterRef("pk"), subject_id__in=seed_subject_ids)
                       .values("book_id").annotate(count=Count("*")).values("count"))
    return queryset.annotate(score=(
        Case(When(Exists(courses), then=Value(4.0)), default=Value(0.0), output_field=FloatField())
        + Case(When(area_id__in=profile.area_ids, then=Value(2.0)), default=Value(0.0), output_field=FloatField())
        + Case(When(Exists(genres), then=Value(1.5)), default=Value(0.0), output_field=FloatField())
        + Coalesce(Subquery(shared_subjects, output_field=FloatField()), Value(0.0))
    ))


def _seed_subject_ids(seed_book_ids: Sequence[str]) -> list[int]:
    return list(Book.subjects.through.objects.filter(book_id__in=seed_book_ids)
                .values_list("subject_id", flat=True).distinct())


def _course_area_score(queryset: QuerySet[Book], profile: Profile) -> QuerySet[Book]:
    """Anota `score` só com o estudo do visitante: curso 4 e área 2."""
    courses = Book.courses.through.objects.filter(book_id=OuterRef("pk"), course_id__in=profile.course_ids)
    return queryset.annotate(score=(
        Case(When(Exists(courses), then=Value(4.0)), default=Value(0.0), output_field=FloatField())
        + Case(When(area_id__in=profile.area_ids, then=Value(2.0)), default=Value(0.0), output_field=FloatField())
    ))


def _ranked(queryset: QuerySet[Book]) -> list[tuple[str, float]]:
    """(id, pontuação) dos melhores candidatos de `queryset`, já anotado com
    `score`, do mais ao menos relevante."""
    rows = queryset.order_by("-score", *_tie_breakers()).values_list("id", "score")[:SHELF_CANDIDATES]
    return [(book_id, float(score)) for book_id, score in rows]


def _arrange(ranked: Sequence[tuple[str, float]], shown: set[str], rng: random.Random | None) -> list[str]:
    """Ids de `ranked` que ainda não estão na página, na ordem da prateleira.

    Sem `rng`, a ordem de relevância. Com ele, sorteia a ordem dos
    `SHUFFLE_WINDOW` melhores com peso pela pontuação (amostragem ponderada de
    Efraimidis–Spirakis): os mais relevantes tendem a vir antes, mas cada semente
    mostra outra seleção.
    """
    fresh = [(book_id, weight) for book_id, weight in ranked if book_id not in shown]
    if rng is None:
        return [book_id for book_id, _ in fresh]
    window = fresh[:SHUFFLE_WINDOW]
    # +1: há candidatos com pontuação 0 (gêneros sem curso nem área em comum)
    window.sort(key=lambda item: rng.random() ** (1 / (item[1] + 1)), reverse=True)
    return [book_id for book_id, _ in window + fresh[SHUFFLE_WINDOW:]]


def _interleave(lists: Sequence[Sequence[str]]) -> list[str]:
    """Um de cada lista por vez, sem repetir: nenhuma lista domina a prateleira."""
    return list(dict.fromkeys(book_id for round_ in zip_longest(*lists) for book_id in round_ if book_id))


# Prateleiras da home, na ordem da página. A IA também escolhe um livro de cada.
SHELF_KINDS: tuple[ShelfKind, ...] = ("yourGenres", "forYou", "fromYourBooks")
SHELF_IDS: dict[ShelfKind, str] = {"yourGenres": "your-genres", "forYou": "for-you", "fromYourBooks": "from-your-books"}


def _ranked_groups(profile: Profile) -> dict[ShelfKind, list[list[tuple[str, float]]]]:
    """Candidatos de cada prateleira, em listas que se intercalam:

    - "dos seus gêneros": uma lista por gênero escolhido, ordenada pela afinidade
      com o perfil (curso, área, gênero e assuntos dos títulos escolhidos);
    - "escolhidos para você": curso e área do visitante (curso 4, área 2);
    - "parecidos com os que você escolheu": a afinidade de cada título escolhido
      (até `MAX_SIMILAR_SEEDS`).

    Os títulos escolhidos nunca entram.
    """
    seeds = list(Book.objects.filter(is_active=True, id__in=profile.seed_book_ids))
    seeds.sort(key=lambda book: profile.seed_book_ids.index(book.id))
    pool = recommendable().exclude(id__in=profile.seed_book_ids)
    scored = _profile_score(pool, profile, _seed_subject_ids([book.id for book in seeds]))
    return {
        "yourGenres": [_ranked(scored.filter(genres=genre))
                       for genre in LiteraryGenre.objects.filter(slug__in=profile.genre_ids)],
        "forYou": [_ranked(_course_area_score(pool, profile).filter(score__gt=0))],
        "fromYourBooks": [[(book_id, float(points)) for book_id, points in affinity_ranking(seed, min_score=1)]
                          for seed in seeds[:MAX_SIMILAR_SEEDS]],
    }


def home_shelves(profile: Profile, shuffle_seed: int | None = None) -> list[Shelf]:
    """Prateleiras da home, nesta ordem: "dos seus gêneros" (mescla dos gêneros
    escolhidos), "escolhidos para você" (curso e área) e "parecidos com os que você
    escolheu" (mescla dos títulos escolhidos).

    Cada livro aparece uma vez só na página, na primeira prateleira que o mostra,
    e os títulos escolhidos não aparecem. Só ficam as prateleiras com pelo menos 3
    livros: sem gêneros escolhidos, por exemplo, a primeira não aparece.

    Args:
        profile: Preferências do visitante.
        shuffle_seed: Semente do sorteio entre os melhores candidatos de cada
            prateleira; a mesma semente dá as mesmas prateleiras. None mantém a
            ordem de relevância.
    """
    rng = None if shuffle_seed is None else random.Random(shuffle_seed)
    groups = _ranked_groups(profile)
    shown = set(profile.seed_book_ids)
    shelves: list[Shelf] = []
    for kind in SHELF_KINDS:
        picked = _interleave([_arrange(ranked, shown, rng) for ranked in groups[kind]])[:SHELF_SIZE]
        if len(picked) >= MIN_SHELF_SIZE:
            shelves.append(Shelf(SHELF_IDS[kind], kind, None, picked))
            shown.update(picked)
    return shelves


def shelf_candidates(profile: Profile, exclude_ids: Sequence[str], limit: int) -> dict[ShelfKind, list[str]]:
    """Até `limit` candidatos de cada prateleira da home, na ordem de relevância,
    sem `exclude_ids` e sem repetir um livro entre prateleiras (fica na primeira).
    Usado pela IA, que escolhe um livro de cada."""
    groups = _ranked_groups(profile)
    shown = set(profile.seed_book_ids) | set(exclude_ids)
    result: dict[ShelfKind, list[str]] = {}
    for kind in SHELF_KINDS:
        result[kind] = _interleave([_arrange(ranked, shown, None) for ranked in groups[kind]])[:limit]
        shown.update(result[kind])
    return result


# ---- onboarding
def _picked(ids: Sequence[str], rng: random.Random | None, take: int) -> list[str]:
    """Pega `take` ids da janela recebida.

    Sem `rng`, mantém a ordem de relevância. Com ele, sorteia a ordem antes de
    cortar, para cada semente mostrar outra combinação dentro dos melhores.
    """
    picked = list(ids)
    if rng is not None:
        rng.shuffle(picked)
    return picked[:take]


def _onboarding_window(per_group: int, rng: random.Random | None) -> int:
    """Quantos candidatos cada grupo lê antes do sorteio e do limite por autor.

    Mesmo sem semente, lê pelo menos `ONBOARDING_MIN_WINDOW` candidatos: é dessa
    janela que saem os substitutos quando um autor já atingiu o limite. Com
    semente, a janela cresce com a fatia até `ONBOARDING_MAX_WINDOW`.
    """
    if rng is None:
        return max(per_group, ONBOARDING_MIN_WINDOW)
    return min(ONBOARDING_MAX_WINDOW, max(ONBOARDING_MIN_WINDOW, per_group * 8))


def _author_map(book_ids: Sequence[str]) -> dict[str, tuple[str, ...]]:
    """Autores de cada livro, para limitar repetições no mural."""
    authors: dict[str, list[str]] = {}
    rows = BookAuthor.objects.filter(book_id__in=book_ids).values_list("book_id", "author_id")
    for book_id, author_id in rows:
        authors.setdefault(book_id, []).append(author_id)
    return {book_id: tuple(author_ids) for book_id, author_ids in authors.items()}


def _limit_authors(book_ids: Sequence[str], limit: int,
                   max_per_author: int = MAX_ONBOARDING_AUTHOR_BOOKS) -> list[str]:
    """Mantém no máximo `max_per_author` livros por autor, até `limit` títulos.

    Se a restrição deixar a lista curta, completa com os livros que haviam sido
    descartados, para o mural não ficar menor que o limite por causa da regra.
    """
    unique_ids = list(dict.fromkeys(book_ids))
    if max_per_author <= 0:
        return unique_ids[:limit]
    authors = _author_map(unique_ids)
    counts: dict[str, int] = {}
    picked: list[str] = []
    skipped: list[str] = []
    for book_id in unique_ids:
        book_authors = authors.get(book_id, ())
        if all(counts.get(author_id, 0) < max_per_author for author_id in book_authors):
            picked.append(book_id)
            for author_id in book_authors:
                counts[author_id] = counts.get(author_id, 0) + 1
        else:
            skipped.append(book_id)
        if len(picked) >= limit:
            break
    if len(picked) < limit:
        picked_set = set(picked)
        for book_id in skipped:
            if book_id not in picked_set:
                picked.append(book_id)
                picked_set.add(book_id)
                if len(picked) >= limit:
                    break
    return picked[:limit]


def _extend_with(ids: list[str], candidates: QuerySet[Book], take: int,
                 rng: random.Random | None) -> list[str]:
    """Acrescenta até `take` ids de `candidates` ao final de `ids`.

    A consulta já deve excluir os ids que não podem voltar. Com semente, lê uma
    janela maior e sorteia antes de cortar, como no restante do mural.
    """
    if take <= 0:
        return ids
    window = take if rng is None else max(take, SHUFFLE_WINDOW)
    picked = list(candidates.order_by(*_tie_breakers()).values_list("id", flat=True)[:window])
    return ids + _picked(picked, rng, take)


def onboarding_candidates(area_ids: Sequence[str], course_ids: Sequence[str], limit: int,
                          genre_ids: Sequence[str] = (), shuffle_seed: int | None = None,
                          exclude_ids: Sequence[str] = ()) -> list[str]:
    """Títulos para o visitante escolher no onboarding.

    O limite é dividido entre os gêneros escolhidos, as áreas escolhidas e as dos
    cursos marcados, e os grupos se intercalam na lista. Gêneros e áreas se
    alternam, começando por um gênero, para que as áreas apareçam logo mesmo
    quando há mais grupos que títulos. Dentro de cada área, vêm primeiro os livros
    dos cursos marcados. Se sobrarem menos que o limite, completa com os demais.

    Com semente, cada grupo lê uma janela maior e é sorteado; a ordem dos grupos
    também é sorteada, para que o corte do limite não deixe sempre os mesmos
    gêneros de fora. A parede limita a repetição de um mesmo autor e evita os ids
    de `exclude_ids`; se eles forem necessários para completar o limite, voltam
    só depois dos títulos ainda não vistos.

    Args:
        shuffle_seed: Sorteia a ordem entre os melhores de cada grupo, como nas
            prateleiras da home. A mesma semente dá a mesma lista; sem ela, vale
            a ordem de relevância.
        exclude_ids: Livros já mostrados que devem ficar para o fim, se preciso.
    """
    genres = list(LiteraryGenre.objects.filter(slug__in=genre_ids).values_list("slug", flat=True))
    course_areas = Course.objects.filter(slug__in=course_ids).values_list("area_id", flat=True)
    areas = list(dict.fromkeys([*area_ids, *course_areas]))
    excluded = set(exclude_ids)
    rng = None if shuffle_seed is None else random.Random(shuffle_seed)
    # O mural por gênero não completa a parede com títulos de curso/área: só
    # entram livros que tenham ao menos um dos gêneros pedidos.
    fallback = recommendable()
    if genres:
        fallback = fallback.filter(Exists(Book.genres.through.objects.filter(
            book_id=OuterRef("pk"), literarygenre_id__in=genres)))
    ids: list[str] = []
    if genres or areas:
        per_group = math.ceil(limit / (len(genres) + len(areas)))
        window = _onboarding_window(per_group, rng)
        courses = Book.courses.through.objects.filter(book_id=OuterRef("pk"), course_id__in=course_ids)
        by_genre = [
            _picked(recommendable().filter(genres=genre).exclude(id__in=excluded)
                    .order_by(*_tie_breakers()).values_list("id", flat=True)[:window], rng, window)
            for genre in genres
        ]
        by_area = [
            _picked(recommendable().filter(area_id=area).exclude(id__in=excluded)
                    .annotate(score=Case(When(Exists(courses), then=Value(1)), default=Value(0),
                                         output_field=IntegerField()))
                    .order_by("-score", *_tie_breakers()).values_list("id", flat=True)[:window], rng, window)
            for area in areas
        ]
        by_group = [group for pair in zip_longest(by_genre, by_area) for group in pair if group is not None]
        # Sem a semente, o corte é estável; com ela, cada grupo entra em uma ordem
        # diferente, para "Todos" não omitir sempre os mesmos gêneros.
        if rng is not None:
            rng.shuffle(by_group)
        ids = list(dict.fromkeys(book_id for round_ in zip_longest(*by_group) for book_id in round_ if book_id))
        ids = _limit_authors(ids, limit)
    if len(ids) < limit:
        # Primeiro os títulos ainda não vistos; depois, se o acervo/gênero for
        # pequeno, os repetidos, para o mural continuar com o tamanho esperado.
        ids = _extend_with(ids, fallback.exclude(id__in=ids).exclude(id__in=excluded),
                           limit - len(ids), rng)
    if len(ids) < limit:
        ids = _extend_with(ids, fallback.exclude(id__in=ids), limit - len(ids), rng)
    return ids


def onboarding_similar(book_id: str, limit: int = ONBOARDING_SIMILAR_PICKS,
                       exclude_ids: Sequence[str] = (),
                       genre_ids: Sequence[str] = ()) -> list[str]:
    """Títulos parecidos com um livro escolhido no onboarding.

    Usa a mesma afinidade das leituras relacionadas e tenta variar o autor entre
    os poucos escolhidos. O próprio livro e `exclude_ids` nunca voltam. Com
    `genre_ids`, só entram livros literários desses gêneros: o mural por gênero
    não mistura títulos de curso ou área.

    Args:
        book_id: Livro escolhido pelo visitante.
        limit: Quantos semelhantes devolver.
        exclude_ids: Livros que já estão à vista ou não devem voltar.
        genre_ids: Gêneros aceitos nos semelhantes; vazio aceita qualquer título.

    Returns:
        Até `limit` ids; vazio quando o livro não existe, está inativo ou não tem
        nenhum título com autor ou assunto em comum.
    """
    book = Book.objects.filter(id=book_id, is_active=True).first()
    if book is None or limit <= 0:
        return []
    excluded = set(exclude_ids) | {book_id}
    ranked = [candidate_id for candidate_id, _ in affinity_ranking(
        book, min_score=1, limit=ONBOARDING_SIMILAR_WINDOW) if candidate_id not in excluded]
    if genre_ids:
        allowed = set(Book.genres.through.objects.filter(
            book_id__in=ranked, literarygenre_id__in=genre_ids).values_list("book_id", flat=True))
        ranked = [book_id for book_id in ranked if book_id in allowed]
    return _limit_authors(ranked, limit, max_per_author=1)
