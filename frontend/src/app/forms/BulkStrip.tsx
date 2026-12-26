/** Die Wysyłki DIESES Formulars, live — unter der Nachricht in „Osoby" (nur in der SMS-App des Telefons). */

import { BatchLine } from '../phone/Outgoing';
import { useBatches } from '../phone/outgoingState';

export default function BulkStrip({ source }: { source: string }) {
  const { batches, hold } = useBatches();
  const own = batches.filter((b) => b.source === source).slice(0, 5);
  if (own.length === 0) return null;
  return <div className="ph-out">{own.map((b) => <BatchLine key={b.id} batch={b} hold={hold} />)}</div>;
}
