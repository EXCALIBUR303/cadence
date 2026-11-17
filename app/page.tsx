import { RootGate } from "@/components/shell/root-gate";

/** Data is on-device, so the "first visit?" decision happens in the browser. */
export default function Home() {
  return <RootGate />;
}
