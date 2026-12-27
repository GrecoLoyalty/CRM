// Sonidos de aviso generados en el navegador: sin archivos que descargar.
let contexto: AudioContext | null = null;

// Los navegadores no dejan sonar nada hasta el primer clic o tecla.
export function prepararSonido() {
  try {
    contexto ??= new AudioContext();
    if (contexto.state === "suspended") contexto.resume().catch(() => {});
  } catch {
    contexto = null;
  }
}

export function sonar(tipo: "mensaje" | "aviso") {
  if (!contexto || contexto.state !== "running") return;
  const notas = tipo === "mensaje" ? [660, 880] : [784, 988, 1175];
  notas.forEach((frecuencia, i) => {
    const inicio = contexto!.currentTime + i * 0.13;
    const oscilador = contexto!.createOscillator();
    const volumen = contexto!.createGain();
    oscilador.frequency.value = frecuencia;
    volumen.gain.setValueAtTime(0.0001, inicio);
    volumen.gain.exponentialRampToValueAtTime(0.25, inicio + 0.02);
    volumen.gain.exponentialRampToValueAtTime(0.0001, inicio + 0.25);
    oscilador.connect(volumen).connect(contexto!.destination);
    oscilador.start(inicio);
    oscilador.stop(inicio + 0.27);
  });
}
