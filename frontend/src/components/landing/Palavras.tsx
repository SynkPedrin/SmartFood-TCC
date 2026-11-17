/**
 * Divide um texto em palavras mascaradas (`.w > span`) para a revelação
 * palavra a palavra. `destaque` recebe a palavra e devolve uma classe extra.
 */
export function Palavras({ texto, destaque }: { texto: string; destaque?: (palavra: string) => string | undefined }) {
  const palavras = texto.split(' ')
  return (
    <>
      {palavras.map((p, i) => (
        <span key={i}>
          <span className="w">
            <span className={destaque?.(p)}>{p}</span>
          </span>
          {i < palavras.length - 1 ? ' ' : null}
        </span>
      ))}
    </>
  )
}
