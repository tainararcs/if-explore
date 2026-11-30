const STORAGE_KEY = 'if-explore:chip-scroll-hint'

// Vale para a página atual: impede duas linhas de chips mostrarem o indicativo
// ao mesmo tempo, mesmo quando o armazenamento está bloqueado.
let claimedInPage = false

/**
 * Reserva o indicativo de rolagem dos chips para a primeira linha que transborda.
 *
 * O indicativo aparece uma vez por navegador: depois de dispensado, a marca no
 * `localStorage` impede que volte nas próximas visitas.
 *
 * @returns `true` quando esta linha deve mostrar o indicativo.
 */
export function claimChipScrollHint(): boolean {
  if (claimedInPage) {
    return false
  }
  try {
    if (window.localStorage.getItem(STORAGE_KEY) === '1') {
      return false
    }
  } catch {
    // Sem armazenamento disponível: o flag da página ainda evita repetir.
  }
  claimedInPage = true
  return true
}

/**
 * Marca o indicativo como visto, para não aparecer de novo neste navegador.
 */
export function markChipScrollHintSeen(): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, '1')
  } catch {
    // Sem armazenamento disponível: o flag da página já vale para esta visita.
  }
}
