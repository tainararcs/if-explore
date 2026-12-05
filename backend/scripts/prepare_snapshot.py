"""Gera o snapshot congelado do acervo para o deploy do teste SUS.

O snapshot é uma cópia consistente do SQLite local, sem dados de acesso e com a
disponibilidade congelada. Ele é comprimido em um `.gz` que vai como asset de
uma release pública do GitHub; o `Dockerfile.prod` baixa esse asset no build e
grava o banco em `/data/db.sqlite3`, porque o Render Free não tem disco
persistente.

O congelamento marca `copies_checked_at` e zera as contagens exatas da consulta
ao vivo (`copies_available`, `loans_total`): a API passa a mostrar apenas a
situação vinda da sincronização, como descrito no documento do teste. No
deploy, defina `COPIES_LIVE_MAX_AGE_MINUTES=525600`; sem isso, a página do livro
volta a consultar o PHL 15 minutos depois do congelamento.

Uso (a partir de `backend/`, com o `runserver` parado):

    python scripts/prepare_snapshot.py
    python scripts/prepare_snapshot.py --source db.sqlite3 --output catalog-frozen.db.gz
"""

from __future__ import annotations

import argparse
import gzip
import hashlib
import shutil
import sqlite3
import sys
import tempfile
from contextlib import closing
from datetime import date
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[1]

#: Tabelas de acesso que não podem ir para o snapshot público, na ordem em que
#: devem ser apagadas (o log do admin referencia o usuário).
SENSITIVE_TABLES = (
    "django_admin_log",
    "auth_user_user_permissions",
    "auth_user_groups",
    "auth_user",
    "django_session",
)

#: Tag sugerida para a release; o `CATALOG_URL` do deploy precisa apontar para
#: o asset dela.
DEFAULT_RELEASE_TAG = f"catalog-{date.today():%Y-%m-%d}"


def _quote(path: Path) -> str:
    """Escapa um caminho para o literal SQL do `VACUUM INTO`."""
    return "'" + str(path).replace("'", "''") + "'"


def _table_exists(connection: sqlite3.Connection, name: str) -> bool:
    """Indica se a tabela existe no banco (o snapshot pode vir de outra versão)."""
    return (
        connection.execute(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", (name,)
        ).fetchone()
        is not None
    )


def copy_consistently(source: Path, destination: Path) -> None:
    """Copia o banco com `VACUUM INTO`, sem depender dos arquivos `-wal`/`-shm`.

    Args:
        source: Banco SQLite de origem, possivelmente em modo WAL.
        destination: Arquivo novo que recebe a cópia.

    Raises:
        sqlite3.Error: A origem não pôde ser lida ou o destino já existe.
    """
    with closing(sqlite3.connect(source, isolation_level=None)) as connection:
        connection.execute(f"VACUUM INTO {_quote(destination)}")


def remove_sensitive_data(connection: sqlite3.Connection) -> dict[str, int]:
    """Apaga usuários, sessões e o log do admin, devolvendo quantas linhas saíram.

    Args:
        connection: Conexão autocommit com a cópia congelada.

    Returns:
        O número de linhas removidas de cada tabela existente.
    """
    removed: dict[str, int] = {}
    for table in SENSITIVE_TABLES:
        if _table_exists(connection, table):
            removed[table] = connection.execute(f"DELETE FROM {table}").rowcount
    return removed


def freeze_availability(connection: sqlite3.Connection) -> int:
    """Congela a disponibilidade dos livros, devolvendo quantos foram marcados.

    A consulta ao vivo só roda quando `copies_checked_at` é nulo ou antigo.
    Com a data preenchida (e a validade larga no deploy), a página do livro usa
    o `copy_status` da sincronização e não faz nenhuma requisição ao PHL. As
    contagens exatas ficam nulas para não exibir números potencialmente velhos.

    Args:
        connection: Conexão autocommit com a cópia congelada.

    Returns:
        O número de livros atualizados.
    """
    cursor = connection.execute(
        "UPDATE catalog_book SET copies_checked_at = CURRENT_TIMESTAMP, "
        "copies_available = NULL, loans_total = NULL"
    )
    return cursor.rowcount


def compact(connection: sqlite3.Connection) -> None:
    """Compacta o arquivo e o deixa sem journal WAL para o asset final."""
    connection.execute("VACUUM")
    connection.execute("PRAGMA optimize")
    connection.execute("PRAGMA journal_mode=DELETE").fetchone()


def validate(connection: sqlite3.Connection) -> tuple[int, int]:
    """Confere a integridade e as tabelas que a API usa.

    Args:
        connection: Conexão com a cópia congelada.

    Returns:
        A contagem de livros e a de documentos no índice FTS5.

    Raises:
        RuntimeError: O banco está corrompido, vazio ou sem índice de busca.
    """
    integrity = connection.execute("PRAGMA integrity_check").fetchone()[0]
    if integrity != "ok":
        raise RuntimeError(f"integridade do snapshot falhou: {integrity}")

    books = connection.execute("SELECT COUNT(*) FROM catalog_book").fetchone()[0]
    if books == 0:
        raise RuntimeError("o snapshot não tem livros")

    indexed = connection.execute("SELECT COUNT(*) FROM catalog_book_fts").fetchone()[0]
    if indexed == 0:
        raise RuntimeError("o índice de busca (FTS5) está vazio")

    return books, indexed


def compress(source: Path, destination: Path) -> None:
    """Comprime o banco em `.gz` sem carregar o arquivo inteiro na memória."""
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = destination.with_name(destination.name + ".tmp")
    try:
        with source.open("rb") as raw, gzip.open(temporary, "wb", compresslevel=9) as compressed:
            shutil.copyfileobj(raw, compressed)
        temporary.replace(destination)
    finally:
        temporary.unlink(missing_ok=True)


def file_sha256(path: Path) -> str:
    """Calcula o SHA-256 do asset, para conferir o upload da release."""
    digest = hashlib.sha256()
    with path.open("rb") as file:
        for chunk in iter(lambda: file.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _megabytes(size: int) -> str:
    """Formata um tamanho em MB com uma casa decimal."""
    return f"{size / (1024 * 1024):.1f} MB"


def main(argv: list[str] | None = None) -> int:
    """Executa o snapshot e relata o resultado.

    Args:
        argv: Argumentos de linha de comando; padrão é `sys.argv[1:]`.

    Returns:
        0 em sucesso; 1 quando o banco de origem ou o destino não servem.
    """
    parser = argparse.ArgumentParser(
        description="Gera o snapshot congelado do acervo para o deploy do teste SUS."
    )
    parser.add_argument(
        "--source",
        type=Path,
        default=BASE_DIR / "db.sqlite3",
        help="Banco SQLite local (padrão: backend/db.sqlite3).",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=BASE_DIR / "catalog-frozen.db.gz",
        help="Arquivo comprimido de saída (padrão: backend/catalog-frozen.db.gz).",
    )
    args = parser.parse_args(argv)

    source = args.source.resolve()
    output = args.output.resolve()

    if not source.is_file():
        print(f"Banco não encontrado: {source}", file=sys.stderr)
        return 1
    if source == output:
        print("A saída não pode ser o próprio banco de origem.", file=sys.stderr)
        return 1

    with tempfile.TemporaryDirectory(prefix="if-explore-snapshot-") as directory:
        frozen = Path(directory) / "catalog-frozen.db"
        copy_consistently(source, frozen)

        with closing(sqlite3.connect(frozen, isolation_level=None)) as connection:
            removed = remove_sensitive_data(connection)
            frozen_books = freeze_availability(connection)
            compact(connection)
            books, indexed = validate(connection)

        compressed_size = frozen.stat().st_size
        compress(frozen, output)

    print(f"Snapshot gerado: {output}")
    print(f"  banco congelado: {_megabytes(compressed_size)}")
    print(f"  comprimido: {_megabytes(output.stat().st_size)}")
    print(f"  livros: {books} (índice de busca: {indexed})")
    print(f"  disponibilidade congelada: {frozen_books} títulos")
    removed_report = ", ".join(f"{table}={count}" for table, count in removed.items())
    print(f"  removidos: {removed_report or 'nenhuma tabela de acesso'}")
    print(f"  sha256: {file_sha256(output)}")
    print()
    print(
        "No deploy, defina COPIES_LIVE_MAX_AGE_MINUTES=525600: sem isso, a "
        "página do livro volta a consultar o PHL após 15 minutos."
    )
    print(
        "Publique o arquivo como asset da release "
        f"`{DEFAULT_RELEASE_TAG}` em "
        f"https://github.com/tainararcs/if-explore/releases e aponte o "
        "CATALOG_URL do serviço para ele."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
