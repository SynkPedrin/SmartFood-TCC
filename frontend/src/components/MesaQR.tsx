"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import toast from "react-hot-toast";
import { Copy, ExternalLink } from "lucide-react";
import { urlDasMesas } from "@/lib/site";

/** QR code do cardápio de uma mesa, com link direto e cópia. */
export function MesaQR({ numero }: { numero: number }) {
  const [imagem, setImagem] = useState("");
  const [erro, setErro] = useState(false);
  // Componente só existe no navegador (dentro do modal), então window está disponível.
  const url = `${urlDasMesas()}/totem?mesa=${numero}`;

  useEffect(() => {
    let vivo = true;
    QRCode.toDataURL(url, {
      width: 360,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#0d0d10", light: "#ffffff" },
    })
      .then((src) => vivo && setImagem(src))
      .catch(() => vivo && setErro(true));
    return () => {
      vivo = false;
    };
  }, [url]);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copiado.");
    } catch {
      toast.error("Não foi possível copiar. Selecione o link abaixo.");
    }
  }

  return (
    <div className="g-qr">
      <div className="g-qr-moldura">
        {imagem ? (
          <img src={imagem} width={240} height={240} alt={`QR code do cardápio da mesa ${numero}`} />
        ) : (
          <p className="g-qr-estado">{erro ? "Não foi possível gerar o QR code. Use o link abaixo." : "Gerando QR code…"}</p>
        )}
        <span className="g-qr-mesa">
          Mesa <strong className="num">{String(numero).padStart(2, "0")}</strong>
        </span>
      </div>
      <p className="g-qr-dica">Aponte a câmera do celular para abrir o cardápio já nesta mesa.</p>
      <code className="g-qr-link">{url}</code>
      <div className="g-qr-acoes">
        <button className="btn btn-ghost" onClick={copiar} disabled={!url}>
          <Copy size={15} /> Copiar link
        </button>
        <a href={url} target="_blank" rel="noreferrer" className="btn btn-primary">
          <ExternalLink size={15} /> Abrir cardápio
        </a>
      </div>
    </div>
  );
}
