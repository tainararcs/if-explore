/** Maior semente aceita pela API (inteiro de 31 bits). */
const MAX_SHUFFLE_SEED = 2 ** 31 - 1

function isShuffleSeed(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= MAX_SHUFFLE_SEED
}

/**
 * Gera uma semente nova para o sorteio das recomendações.
 *
 * @returns Inteiro entre 0 e 2³¹ − 1.
 */
export function createShuffleSeed(): number {
  return Math.floor(Math.random() * (MAX_SHUFFLE_SEED + 1))
}

/**
 * Gera uma semente nova e a guarda na sessão para a tela que usa `storageKey`.
 *
 * @param storageKey - Chave da sessão usada por uma tela de recomendações.
 * @returns A semente; ela vale só na tela se a gravação falhar.
 */
export function renewShuffleSeed(storageKey: string): number {
  const seed = createShuffleSeed()
  try {
    window.sessionStorage.setItem(storageKey, String(seed))
  } catch {
    // Armazenamento indisponível (modo privado, bloqueio): vale só nesta tela.
  }
  return seed
}

/**
 * Semente de sorteio guardada na sessão.
 *
 * A mesma semente dá as mesmas recomendações: a tela não muda quando o visitante
 * abre um livro e volta, mas muda numa visita nova. Valor ausente ou inválido
 * gera uma semente nova.
 *
 * @param storageKey - Chave da sessão usada por uma tela de recomendações.
 * @returns Inteiro entre 0 e 2³¹ − 1.
 */
export function loadShuffleSeed(storageKey: string): number {
  try {
    const seed = Number(window.sessionStorage.getItem(storageKey) ?? Number.NaN)
    if (isShuffleSeed(seed)) {
      return seed
    }
  } catch {
    // Sem acesso ao armazenamento: segue com uma semente nova.
  }
  return renewShuffleSeed(storageKey)
}
