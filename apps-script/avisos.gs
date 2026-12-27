/**
 * Aviso de turnos nuevos — Peluquería Clau&Juli
 * Va pegado en un proyecto de Google Apps Script dentro de la cuenta de Gmail de la peluquería.
 * Recibe cada turno nuevo desde la base de datos y le manda un mail a esa misma cuenta.
 * (El token evita que cualquiera que conozca el link pueda mandar avisos falsos.)
 */
const TOKEN = "CAMBIAR_POR_UN_TOKEN_LARGO_Y_SECRETO"; // el mismo valor va en la tabla ajustes_privados (columna token)

// El destinatario queda fijo acá: aunque alguien consiga el token, no puede mandar mails a otras direcciones.
const PARA = "CAMBIAR_POR_EL_MAIL_DE_LA_PELUQUERIA"; // el Gmail que recibe los avisos

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.token !== TOKEN) return salida("token inválido");
    const para = PARA;
    MailApp.sendEmail({
      to: para,
      subject: d.asunto || "Turno nuevo",
      body: (d.resumen || "") + "\n\n— Aviso automático de Peluquería Clau&Juli",
      name: "Peluquería Clau&Juli",
    });
    return salida("ok");
  } catch (err) {
    return salida("error: " + err);
  }
}

function salida(texto) {
  return ContentService.createTextOutput(texto);
}
