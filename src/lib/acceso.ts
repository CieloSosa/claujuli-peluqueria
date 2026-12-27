/**
 * Acceso al panel con cuenta de Supabase Auth (mail + contraseña).
 * Solo los mails de la tabla `admins` pueden leer turnos y editar; la seguridad real la
 * imponen las políticas RLS de la base, no esta pantalla.
 */
import { useEffect, useState } from "react";
import { supabase } from "./supabase";

export type EstadoAcceso = "cargando" | "fuera" | "sin-permiso" | "admin";

async function evaluar(): Promise<EstadoAcceso> {
  if (!supabase) return "fuera";
  const { data } = await supabase.auth.getSession();
  if (!data.session) return "fuera";
  const { data: ok } = await supabase.rpc("soy_admin");
  return ok ? "admin" : "sin-permiso";
}

export function useAcceso() {
  const [estado, setEstado] = useState<EstadoAcceso>("cargando");
  useEffect(() => {
    let vivo = true;
    const refrescar = () => evaluar().then((e) => vivo && setEstado(e));
    refrescar();
    const sub = supabase?.auth.onAuthStateChange(() => { refrescar(); });
    return () => { vivo = false; sub?.data.subscription.unsubscribe(); };
  }, []);
  return estado;
}

export const entrar = async (email: string, clave: string) => {
  const { error } = await supabase!.auth.signInWithPassword({ email: email.trim(), password: clave });
  return error ? traducir(error.message) : "";
};
export const crearCuenta = async (email: string, clave: string) => {
  const { data, error } = await supabase!.auth.signUp({ email: email.trim(), password: clave, options: { emailRedirectTo: location.origin + location.pathname } });
  if (error) return traducir(error.message);
  return data.session ? "" : "Te mandamos un mail para confirmar la cuenta. Abrilo y después entrá acá.";
};
export const recuperar = async (email: string) => {
  const { error } = await supabase!.auth.resetPasswordForEmail(email.trim(), { redirectTo: location.origin + location.pathname });
  return error ? traducir(error.message) : "Si el mail existe, te mandamos un link para cambiar la contraseña.";
};
export const cambiarClave = async (clave: string) => {
  const { error } = await supabase!.auth.updateUser({ password: clave });
  return error ? traducir(error.message) : "";
};
export const salir = () => supabase?.auth.signOut();

const traducir = (m: string) =>
  /invalid login/i.test(m) ? "Mail o contraseña incorrectos." :
  /already registered/i.test(m) ? "Ese mail ya tiene cuenta: entrá con tu contraseña." :
  /at least/i.test(m) ? "La contraseña necesita al menos 6 caracteres." :
  /not confirmed/i.test(m) ? "Falta confirmar el mail: revisá tu bandeja." : m;
