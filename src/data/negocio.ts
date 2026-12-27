import type { Config, Horario, Profesional, Servicio } from "../lib/tipos";

const foto = (id: string, w = 900, h?: number) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}${h ? `&h=${h}` : ""}&q=70`;

/**
 * Valores iniciales de Peluquería Clau&Juli.
 * Todo esto se edita desde el panel (/admin); este archivo solo define el punto de partida.
 * Datos marcados como PROVISORIO están a la espera de confirmación.
 */
const semana = (franjas: [string, string][], dias: number[]): Horario =>
  Object.fromEntries(dias.map((d) => [d, franjas]));

// PROVISORIO: horarios de atención hasta que Claudia los confirme.
const HORARIO_BASE = semana([["09:00", "13:00"], ["15:00", "19:00"]], [2, 3, 4, 5, 6]);

const PROFESIONALES: Profesional[] = [
  { id: "claudia", nombre: "Claudia", rol: "Peluquera & colorista", bio: "", foto: "", color: "#1d6fa5", horario: HORARIO_BASE },
  { id: "juli", nombre: "Juli", rol: "Peluquera & estilista", bio: "", foto: "", color: "#4aa3d4", horario: HORARIO_BASE },
];

const dos = ["claudia", "juli"];
const S = (
  id: string, nombre: string, categoria: string, duracion: number, precio: number, descripcion: string, imagen: string, extra: Partial<Servicio> = {}
): Servicio => ({ id, nombre, categoria, duracion, precio, descripcion, imagen, profesionales: dos, activo: true, ...extra });

// Los nombres salen del cartel. Precios en 0 = "Consultar" hasta cargarlos. Duraciones PROVISORIAS.
const SERVICIOS: Servicio[] = [
  S("promo-lavado-corte", "Lavado + corte", "Promos", 60, 15000, "Promo: lavado y corte a medida.", foto("1562322140-8baeececf3df", 700, 500), { promo: "Promo" }),
  S("corte", "Corte de pelo", "Cabello", 45, 0, "Corte a medida, para vos.", foto("1580618672591-eb180b1a973f", 700, 500)),
  S("lavado", "Lavado", "Cabello", 30, 0, "Lavado y peinado.", foto("1560066984-138dadb4c035", 700, 500)),
  S("tintura", "Tintura", "Color", 120, 0, "Color completo o retoque de raíz.", foto("1522337360788-8b13dee7a37e", 700, 500)),
  S("claritos", "Claritos", "Color", 150, 0, "Iluminación suave para dar luz al pelo.", foto("1519699047748-de8e457a634e", 700, 500)),
  S("mechitas", "Mechitas", "Color", 150, 0, "Mechas a tu gusto.", foto("1559599101-f09722fb4948", 700, 500)),
  S("balayage", "Balayage", "Color", 180, 0, "Degradé a mano alzada, resultado natural.", foto("1527799820374-dcf8d9d4a388", 700, 500)),
  S("iluminacion", "Iluminación", "Color", 150, 0, "Reflejos y luminosidad.", foto("1516975080664-ed2fc6a32937", 700, 500)),
  S("alisado", "Alisado", "Tratamientos", 120, 0, "Alisado para un pelo prolijo y sin frizz.", foto("1595476108010-b4d1f102b1b1", 700, 500)),
  S("keratina", "Keratina", "Tratamientos", 120, 0, "Nutrición profunda y brillo.", foto("1595476108010-b4d1f102b1b1", 700, 500)),
  S("cera-rostro", "Depilación con cera · Rostro", "Depilación", 20, 0, "Depilación facial con cera.", foto("1487412947147-5cebf100ffc2", 700, 500)),
  S("cera-cuerpo", "Depilación con cera · Cuerpo", "Depilación", 45, 0, "Depilación corporal con cera.", foto("1487412947147-5cebf100ffc2", 700, 500)),
];

export const CONFIG_INICIAL: Config = {
  negocio: {
    nombre: "Clau&Juli",
    prefijo: "Peluquería",
    bajada: "Estilismo & Belleza",
    slogan: "Tu pelo, tu estilo.",
    descripcion:
      "Peluquería de estilismo y belleza en Potrero de los Funes. Corte, color, tratamientos y depilación con cera, con atención cálida y a tu medida.",
    barrio: "Potrero de los Funes, San Luis",
    direccion: "Los Molles 450, Potrero de los Funes, San Luis, Argentina",
    telefono: "11 6171 8772",
    whatsapp: "5491161718772",
    email: "",
    instagram: "", // PENDIENTE: cargar desde el panel
    facebook: "",
    mapa: { lat: -33.2316, lng: -66.2142 },
    horarios: [
      { dias: "Martes a sábados", horas: "9 a 13 y 15 a 19 h" }, // PROVISORIO
      { dias: "Domingos y lunes", horas: "Cerrado" },
    ],
    avisoSinTurno: "Atendemos con y sin turno",
    anuncio: "Promo: Lavado + corte $15.000",
    anticipacionMin: 60,
    diasReserva: 21,
    sena: { activa: false, monto: 10000 },
    fotos: {
      hero: foto("1633681926022-84c23e8cb2d6", 1800),
      nosotros: foto("1600948836101-f9ffda59d250", 1100),
      galeria: [
        foto("1559599101-f09722fb4948", 700, 860),
        foto("1580618672591-eb180b1a973f", 700, 520),
        foto("1560066984-138dadb4c035", 700, 520),
        foto("1604654894610-df63bc536371", 700, 860),
        foto("1527799820374-dcf8d9d4a388", 700, 520),
        foto("1516975080664-ed2fc6a32937", 700, 520),
      ],
    },
  },
  profesionales: PROFESIONALES,
  servicios: SERVICIOS,
  resenas: [],
  avisos: { emailDestino: "", webhookUrl: "", whatsappAvisos: true },
};

/** Fotos de relleno: se reconocen para avisar en el panel que todavía faltan las reales. */
export const esFotoDeRelleno = (url: string) => url.includes("images.unsplash.com");
