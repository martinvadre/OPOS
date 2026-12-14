export const pairingRequestError = 'Couldn’t get a pairing code.'

const specificPairingErrors = new Set([
  'Too many pending pairings. Try again shortly.',
])

export function pairingFailureMessage(cause: unknown) {
  const message = cause instanceof Error ? cause.message : ''
  if (specificPairingErrors.has(message)) return message
  return pairingRequestError
}
