"""Rotas da API do acervo (montadas em /api/ por `config.urls`).

As rotas só validam parâmetros, chamam os serviços e convertem o resultado nos
schemas; as regras ficam em `catalog.services`. Listas na query string usam a
chave repetida: `?area=technology&area=humanities`.
"""

from __future__ import annotations

from typing import Literal

from django.conf import settings
from django.http import HttpRequest, HttpResponseRedirect
from ninja import Query, Router
from ninja.errors import HttpError
from ninja.throttling import AnonRateThrottle

from catalog.models import Book, Course, KnowledgeArea, LiteraryGenre, SyncKind, SyncRun, SyncStatus
from catalog.schemas import (
    AreaOut,
    BookDetailOut,
    BookPageOut,
    BookSummaryOut,
    CourseOut,
    DiscoveryIn,
    DiscoveryItemOut,
    DiscoveryOut,
    ExplanationOut,
    GenreOut,
    ProfileIn,
    RecommendationsIn,
    RecommendationsOut,
    RelatedOut,
    SameAuthorOut,
    ShelfOut,
    StatusOut,
    SyncOut,
)
from catalog.services import availability, books, catalog_link, discovery, recommendations

router = Router()

BookType = Literal["book", "ebook", "audiobook", "thesis", "periodical"]
MAX_IDS = 60
MAX_PAGE_SIZE = 100
MAX_QUERY_LENGTH = 200
MAX_LANGUAGE_LENGTH = 40


class DiscoveryThrottle(AnonRateThrottle):
    """Limite por IP dos pedidos de sugestões da IA, que sempre chamam o Gemini."""

    scope = "discovery"


class ExplanationThrottle(AnonRateThrottle):
    """Limite por IP das explicações; mais folgado, porque quase todas vêm do banco."""

    scope = "explanation"


class CatalogLinkThrottle(AnonRateThrottle):
    """Limite por IP dos links para o catálogo, que sempre abrem uma sessão no PHL."""

    scope = "catalog-link"


def _summaries(ids: list[str]) -> list[BookSummaryOut]:
    return [BookSummaryOut.from_model(book) for book in books.load_in_order(ids)]


def _profile(profile: ProfileIn) -> recommendations.Profile:
    return recommendations.Profile(
        area_ids=tuple(profile.area_ids), course_ids=tuple(profile.course_ids),
        seed_book_ids=tuple(profile.seed_book_ids), genre_ids=tuple(profile.genre_ids))


def _active_book(book_id: str) -> Book:
    book = books.with_relations(Book.objects.filter(id=book_id, is_active=True)).first()
    if book is None:
        raise HttpError(404, "livro não encontrado")
    return book


# ---- taxonomia
@router.get("/areas", response=list[AreaOut], by_alias=True, tags=["taxonomia"])
def list_areas(request: HttpRequest) -> list[AreaOut]:
    """Grandes áreas do conhecimento, na ordem de exibição."""
    return [AreaOut.from_model(area) for area in KnowledgeArea.objects.all()]


@router.get("/courses", response=list[CourseOut], by_alias=True, tags=["taxonomia"])
def list_courses(request: HttpRequest) -> list[CourseOut]:
    """Cursos do campus, por nível e nome."""
    return [CourseOut.from_model(course) for course in Course.objects.all()]


@router.get("/genres", response=list[GenreOut], by_alias=True, tags=["taxonomia"])
def list_genres(request: HttpRequest) -> list[GenreOut]:
    """Gêneros literários, na ordem de exibição."""
    return [GenreOut.from_model(genre) for genre in LiteraryGenre.objects.all()]


@router.get("/languages", response=list[str], tags=["taxonomia"])
def list_languages(request: HttpRequest) -> list[str]:
    """Idiomas do acervo, como o catálogo grava, do com mais livros ao com menos."""
    return books.languages()


# ---- livros
@router.get("/books", response=BookPageOut, by_alias=True, tags=["livros"])
def list_books(
    request: HttpRequest,
    q: str = Query("", max_length=MAX_QUERY_LENGTH, description="Texto livre: título, autor, assunto, sinopse."),
    ids: list[str] = Query([], description="Livros pedidos, na ordem dada; ignora os demais parâmetros."),
    area: list[str] = Query([], description="Áreas (OU)."),
    course: list[str] = Query([], description="Cursos (OU)."),
    genre: list[str] = Query([], description="Gêneros (OU)."),
    type_: list[BookType] = Query([], alias="type", description="Tipos de documento (OU)."),
    available: bool | None = Query(None, description="Só com (true) ou sem (false) exemplar livre para "
                                   "empréstimo; títulos de situação incerta ou sem exemplar ficam fora dos dois."),
    language: list[str] = Query([], description="Idiomas como o catálogo grava, ex.: Inglês (OU)."),
    year_from: int | None = Query(None, alias="yearFrom", ge=0, le=9999, description="Publicado a partir de."),
    year_to: int | None = Query(None, alias="yearTo", ge=0, le=9999, description="Publicado até."),
    prefer_area: list[str] = Query([], alias="preferArea", description="Áreas que vêm primeiro."),
    sort: books.SortOrder | None = Query(None, description="Padrão: relevance com q, popular sem."),
    page: int = Query(1, ge=1),
    page_size: int = Query(24, ge=1, le=MAX_PAGE_SIZE, alias="pageSize"),
) -> BookPageOut:
    """Busca e lista livros ativos, paginados."""
    if ids:
        if len(ids) > MAX_IDS:
            raise HttpError(422, "no máximo %d ids por consulta" % MAX_IDS)
        items = _summaries(ids)
        return BookPageOut(items=items, total=len(items), page=1, page_size=len(items))
    filters = _filters(area, course, genre, type_, available, language, year_from, year_to)
    result = books.search(q, filters, sort=sort, prefer_area_ids=prefer_area, page=page, page_size=page_size)
    return BookPageOut(items=_summaries(result.ids), total=result.total, page=page, page_size=page_size)


def _filters(area: list[str], course: list[str], genre: list[str], types: list[BookType], available: bool | None,
             language: list[str], year_from: int | None, year_to: int | None) -> books.BookFilters:
    if any(len(name) > MAX_LANGUAGE_LENGTH for name in language):
        raise HttpError(422, "idioma inválido")
    return books.BookFilters(area_ids=tuple(area), course_ids=tuple(course), genre_ids=tuple(genre),
                             types=tuple(types), available=available, languages=tuple(language),
                             year_from=year_from, year_to=year_to)


@router.get("/books/{book_id}", response=BookDetailOut, by_alias=True, tags=["livros"])
def get_book(request: HttpRequest, book_id: str) -> BookDetailOut:
    """Um livro completo. A disponibilidade é consultada no PHL se tiver mais de 15 min."""
    book = _active_book(book_id)
    if availability.refresh_if_stale(book):
        book = _active_book(book_id)
    return BookDetailOut.from_model(book)


@router.get("/books/{book_id}/related", response=RelatedOut, by_alias=True, tags=["livros"])
def get_related(request: HttpRequest, book_id: str) -> RelatedOut:
    """Outros livros de um autor em comum e os demais por afinidade."""
    result = recommendations.related(_active_book(book_id))
    same_author = None
    if result.same_author:
        author, author_ids = result.same_author
        same_author = SameAuthorOut(author=author, books=_summaries(author_ids))
    return RelatedOut(same_author=same_author, related=_summaries(result.related_ids))


@router.get("/books/{book_id}/catalog", tags=["livros"], throttle=CatalogLinkThrottle(settings.CATALOG_LINK_RATE))
def open_in_catalog(request: HttpRequest, book_id: str) -> HttpResponseRedirect:
    """Redireciona (302) para a ficha do livro no catálogo oficial da biblioteca.

    O catálogo não tem link fixo por título, então cada clique abre uma sessão no
    PHL (1 requisição). Se o PHL falhar, redireciona para a página inicial dele.
    """
    if not Book.objects.filter(id=book_id, is_active=True).exists():
        raise HttpError(404, "livro não encontrado")
    return HttpResponseRedirect(catalog_link.record_url(book_id))


# ---- recomendações
@router.post("/recommendations", response=RecommendationsOut, by_alias=True, tags=["recomendações"])
def get_recommendations(request: HttpRequest, profile: RecommendationsIn) -> RecommendationsOut:
    """Prateleiras da home para as preferências do visitante.

    Com `shuffleSeed`, cada prateleira sorteia entre os seus melhores candidatos:
    a mesma semente dá as mesmas prateleiras. É POST porque o perfil vai no corpo;
    não grava nada.
    """
    shelves = recommendations.home_shelves(_profile(profile), profile.shuffle_seed)
    loaded = {book.id: book for book in books.load_in_order(
        list(dict.fromkeys(book_id for shelf in shelves for book_id in shelf.book_ids)))}
    return RecommendationsOut(
        shelves=[ShelfOut(id=shelf.id, kind=shelf.kind, subject=shelf.subject,
                          books=[BookSummaryOut.from_model(loaded[i]) for i in shelf.book_ids if i in loaded])
                 for shelf in shelves],
        areas=[AreaOut.from_model(area) for area in KnowledgeArea.objects.filter(slug__in=profile.area_ids)],
    )


@router.get("/recommendations/candidates", response=list[BookSummaryOut], by_alias=True, tags=["recomendações"])
def get_candidates(
    request: HttpRequest,
    area: list[str] = Query([], description="Áreas escolhidas."),
    course: list[str] = Query([], description="Cursos escolhidos; seus livros vêm primeiro dentro de cada área."),
    genre: list[str] = Query([], description="Gêneros literários escolhidos; vêm antes das áreas."),
    limit: int = Query(48, ge=1, le=MAX_PAGE_SIZE),
    shuffleSeed: int | None = Query(None, ge=0, le=2**31 - 1,
                                    description="Sorteia a ordem entre os melhores de cada grupo; a mesma semente "
                                                "dá a mesma lista."),
    exclude: list[str] = Query([], max_length=recommendations.MAX_ONBOARDING_EXCLUDED,
                               description="Títulos já mostrados; ficam para o fim se o grupo for pequeno."),
) -> list[BookSummaryOut]:
    """Títulos para o visitante escolher no onboarding."""
    return _summaries(recommendations.onboarding_candidates(area, course, limit, genre, shuffleSeed, exclude))


@router.get("/recommendations/candidates/similar", response=list[BookSummaryOut], by_alias=True,
            tags=["recomendações"])
def get_similar_candidates(
    request: HttpRequest,
    book: str = Query(..., max_length=Book._meta.get_field("id").max_length,
                      description="Livro escolhido no onboarding."),
    limit: int = Query(recommendations.ONBOARDING_SIMILAR_PICKS, ge=1, le=6,
                       description="Quantos semelhantes devolver."),
    exclude: list[str] = Query([], max_length=recommendations.MAX_ONBOARDING_EXCLUDED,
                               description="Títulos já à vista; não devem voltar."),
    genre: list[str] = Query([], description="Gêneros aceitos; vazio aceita qualquer título."),
) -> list[BookSummaryOut]:
    """Títulos parecidos com um livro escolhido no onboarding."""
    return _summaries(recommendations.onboarding_similar(book, limit, exclude, genre))


# ---- descoberta com IA
@router.post("/recommendations/ai", response=DiscoveryOut, by_alias=True, tags=["recomendações"],
             throttle=DiscoveryThrottle(settings.DISCOVERY_RATE))
def post_ai_suggestions(request: HttpRequest, body: DiscoveryIn) -> DiscoveryOut:
    """3 títulos do acervo escolhidos pela IA para o perfil, um de cada prateleira da home
    (`kind`), com um gancho narrativo de cada um.

    O Gemini escolhe só entre candidatos do acervo local e recebe o perfil anônimo
    (nomes de áreas, cursos e gêneros e os títulos escolhidos). Sem chave ou se a
    IA falhar, a seleção é por regras (`source="rules"`). É POST porque o perfil
    vai no corpo; nada do que o visitante envia é gravado.
    """
    result = discovery.discover(_profile(body), body.exclude_ids)
    loaded = {book.id: book for book in books.load_in_order([pick.book_id for pick in result.picks])}
    return DiscoveryOut(
        source=result.source, message=result.message,
        items=[DiscoveryItemOut(book=BookSummaryOut.from_model(loaded[pick.book_id]), kind=pick.kind,
                                 hook=pick.hook)
               for pick in result.picks if pick.book_id in loaded],
    )


@router.get("/books/{book_id}/explanation", response=ExplanationOut, by_alias=True, tags=["descoberta"],
            throttle=ExplanationThrottle(settings.EXPLANATION_RATE))
def get_explanation(request: HttpRequest, book_id: str) -> ExplanationOut:
    """Explicação simplificada do livro gerada por IA, guardada após a primeira vez.

    `text` é null quando não há sinopse nem assuntos, sem chave ou se a IA falhar.
    """
    explanation = discovery.explain(_active_book(book_id))
    if explanation is None:
        return ExplanationOut(text=None, generated_at=None)
    return ExplanationOut(text=explanation.text, generated_at=explanation.created_at)


# ---- status
def _last_sync(kind: SyncKind) -> SyncOut | None:
    run = SyncRun.objects.filter(kind=kind, status=SyncStatus.SUCCESS).first()
    if run is None or run.finished_at is None:
        return None
    return SyncOut(finished_at=run.finished_at, stats=run.stats)


@router.get("/status", response=StatusOut, by_alias=True, tags=["status"])
def get_status(request: HttpRequest) -> StatusOut:
    """Tamanho do acervo local e as últimas sincronizações com o PHL."""
    active = Book.objects.filter(is_active=True)
    return StatusOut(active_books=active.count(),
                     books_with_copies=active.exclude(copy_status="").count(),
                     catalog_sync=_last_sync(SyncKind.CATALOG))
