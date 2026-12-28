import { useEffect, useState } from "react";
import { cargarConfigRemota, getConfig } from "../lib/config";

/**
 * Destino fijo del QR impreso (/#/wsp). El número se cambia desde el panel
 * (Datos y links → WhatsApp) sin reimprimir nada.
 */
export default function IrAWhatsApp() {
  const [link, setLink] = useState("");
  useEffect(() => {
    let activo = true;
    // Se espera la config publicada para no mandar a un número viejo guardado en el celular.
    cargarConfigRemota().catch(() => undefined).then(() => {
      if (!activo) return;
      const url = `https://wa.me/${getConfig().negocio.whatsapp.replace(/\D/g, "")}`;
      setLink(url);
      window.location.replace(url);
    });
    return () => { activo = false; };
  }, []);
  return (
    <main className="contenedor angosto" style={{ padding: "80px 0", textAlign: "center" }}>
      <h2>Abriendo WhatsApp…</h2>
      {link && <p style={{ marginTop: 16 }}><a href={link}><b>Tocá acá si no se abre solo</b></a></p>}
    </main>
  );
}
