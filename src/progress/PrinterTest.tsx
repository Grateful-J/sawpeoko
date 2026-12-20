import { useState } from "react";
import { Modal } from "../components/Modal";
import B1Printer from "./B1Printer";
import "./ShopMode.css";

export default function PrinterTest({ close }: { close: () => void }) {
  const [busy, wait] = useState(false);
  return <Modal className="shop-mode printer-test" label="B1 Pro printer" onCancel={close}>
    <header><strong>Test the B1 Pro</strong><button className="btn" onClick={close}>Close</button></header>
    <main>
      <B1Printer testOnly labels={[]} phone={null} units="half_mm" busy={busy} wait={wait}/>
      <p>For part labels, save CNC or Carbide Create files in Nesting, then open <b>Shop → Shop Mode</b>.</p>
    </main>
  </Modal>;
}
