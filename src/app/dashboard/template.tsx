// Se vuelve a montar en cada cambio de pantalla: da la entrada suave.
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="h-full animate-pantalla">{children}</div>;
}
