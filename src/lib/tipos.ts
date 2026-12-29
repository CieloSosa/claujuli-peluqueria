export type Categoria = string;

export interface Servicio {
  id: string;
  nombre: string;
  categoria: Categoria;
  duracion: number; // minutos
  precio: number; // ARS
  descripcion: string;
  imagen: string;
  profesionales: string[]; // ids de quienes lo hacen
  activo: boolean; // si está en false no se muestra ni se puede reservar
  promo?: string; // etiqueta de promoción, ej. "Promo"
  sinTurno?: boolean; // se atiende también sin turno previo
}

/** Franjas de trabajo por día de la semana (0 = domingo … 6 = sábado), en "HH:MM". */
export type Horario = Partial<Record<number, [string, string][]>>;

export interface Profesional {
  id: string;
  nombre: string;
  rol: string;
  bio: string;
  foto: string;
  color: string;
  horario: Horario;
  visible?: boolean; // aparece en la sección Equipo del sitio (por defecto sí)
  reservable?: boolean; // se puede elegir al reservar online (por defecto sí)
}

export type EstadoTurno = "pendiente_pago" | "confirmado" | "atendido" | "ausente" | "cancelado";

export interface Cliente {
  nombre: string;
  telefono: string;
  email?: string;
  notas?: string;
}

export interface Turno {
  id: string;
  codigo: string;
  servicioId: string;
  profesionalId: string;
  fecha: string; // YYYY-MM-DD
  inicio: string; // HH:MM
  fin: string; // HH:MM
  cliente: Cliente;
  estado: EstadoTurno;
  origen: "web" | "local";
  creadoEn: string; // ISO
  senaPagada?: number; // pesos, si ya se confirmó la seña
  metodoPago?: "mercadopago" | "transferencia";
  comprobante?: string; // ruta del archivo subido por la clienta
  wspEnviado?: boolean; // la clienta tocó "Enviar comprobante por WhatsApp"
  expiraEn?: string; // ISO: hasta cuándo se le guarda el horario mientras no paga
}

export interface Bloqueo {
  id: string;
  profesionalId: string;
  fecha: string;
  inicio: string;
  fin: string;
  motivo: string;
}

export interface Resena { nombre: string; texto: string; estrellas: number }

export interface Negocio {
  nombre: string; // "Clau&Juli"
  prefijo: string; // "Peluquería"
  bajada: string;
  slogan: string;
  descripcion: string;
  barrio: string;
  direccion: string;
  telefono: string;
  whatsapp: string; // solo dígitos con código de país, ej. 5491161718772
  email: string;
  instagram: string;
  facebook: string;
  mapa: { lat: number; lng: number };
  linkMapa?: string;
  horarios: { dias: string; horas: string }[];
  avisoSinTurno: string; // ej. "Atendemos con y sin turno"
  anuncio: string; // franja superior (promos, feriados). Vacío = no se muestra
  anticipacionMin: number;
  diasReserva: number;
  /** Seña obligatoria para reservar online (Mercado Pago). */
  sena?: { activa: boolean; monto: number; recargoMp?: number; mp?: boolean; transferencia?: boolean; alias?: string; titular?: string };
  fotos: { hero: string; nosotros: string; galeria: string[] };
}

export interface Avisos {
  emailDestino: string; // Gmail de quien recibe los turnos nuevos
  webhookUrl: string; // URL (n8n, Make, Apps Script…) que manda el mail
  whatsappAvisos: boolean; // ofrecer al cliente avisar por WhatsApp al local
}

export interface Config {
  negocio: Negocio;
  servicios: Servicio[];
  profesionales: Profesional[];
  resenas: Resena[];
  avisos: Avisos;
}
