import { StrictMode } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Modal } from "./Modal";

afterEach(cleanup);

it("ignores a delayed close from the first Strict Mode mount, but handles a real platform close", () => {
  const cancel = vi.fn();
  render(<StrictMode><Modal label="Shop Mode" onCancel={cancel}>Sheet plan</Modal></StrictMode>);
  const dialog = screen.getByRole("dialog", {name:"Shop Mode"}) as HTMLDialogElement;
  expect(dialog.open).toBe(true);
  fireEvent(dialog, new Event("close"));
  expect(cancel).not.toHaveBeenCalled();
  dialog.removeAttribute("open");
  fireEvent(dialog, new Event("close"));
  expect(cancel).toHaveBeenCalledOnce();
});
