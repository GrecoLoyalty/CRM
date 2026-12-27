import Mensajeria from "@/components/mensajes/Mensajeria";

export default function MensajesPage({ searchParams }: { searchParams: { c?: string } }) {
  return <Mensajeria inicialId={typeof searchParams.c === "string" ? searchParams.c : undefined} />;
}
