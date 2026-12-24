// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UnsavedGuard, leaveUnlessUnsaved } from "@/components/forms/unsaved-guard";
import { browserWarns, clickLink, goBack, nextRouter, openFrom, outsideLink } from "../../helpers/leaving";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

function Page() {
  const [text, setText] = useState("");
  return (
    <>
      <input aria-label="Texto" value={text} onChange={(event) => setText(event.target.value)} />
      <UnsavedGuard hasChanges={() => text !== ""} />
    </>
  );
}
const type = (value: string) => fireEvent.change(screen.getByLabelText("Texto"), { target: { value } });
const dialog = () => screen.queryByRole("alertdialog");
const press = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));

let router: ReturnType<typeof nextRouter>;
beforeEach(() => {
  push.mockReset();
  router = nextRouter();
  openFrom();
});
afterEach(() => {
  cleanup();
  router.stop();
  document.body.replaceChildren();
});

describe("without changes", () => {
  it("nothing asks: links, Back, reload and other ways out", async () => {
    render(<Page />);
    type("a");
    type(""); // back to what it was
    expect(await clickLink(outsideLink("/calendario"))).toBe(false);
    expect(browserWarns()).toBe(false);
    const go = vi.fn();
    leaveUnlessUnsaved(go);
    expect(go).toHaveBeenCalledTimes(1);
    await goBack();
    expect(router.seen).toEqual(["/antes"]);
    expect(dialog()).toBeNull();
  });
});

describe("with changes", () => {
  it("a link asks; 'Continuar aqui' has the focus and stays", async () => {
    render(<Page />);
    type("a");
    expect(await clickLink(outsideLink("/calendario?view=month#fim"))).toBe(true);
    expect(dialog()!.textContent).toContain("Sair sem salvar?");
    expect(dialog()!.textContent).toContain("O que você mudou nesta tela será perdido.");
    await vi.waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Continuar aqui" })));
    await press("Continuar aqui");
    expect(dialog()).toBeNull();
    expect(push).not.toHaveBeenCalled();
    expect((screen.getByLabelText("Texto") as HTMLInputElement).value).toBe("a");
    expect(browserWarns()).toBe(true); // still guarded
  });

  it("'Sair sem salvar' goes where the link was going, without a second question", async () => {
    render(<Page />);
    type("a");
    await clickLink(outsideLink("/calendario?view=month#fim"));
    await press("Sair sem salvar");
    expect(push).toHaveBeenCalledExactlyOnceWith("/calendario?view=month#fim");
    expect(browserWarns()).toBe(false);
  });

  it("lets through what does not leave the screen", async () => {
    render(<Page />);
    type("a");
    expect(await clickLink(outsideLink("/arquivo", { target: "_blank" }))).toBe(false);
    expect(await clickLink(outsideLink("/arquivo", { download: "" }))).toBe(false);
    expect(await clickLink(outsideLink("/arquivo"), { ctrlKey: true })).toBe(false);
    expect(await clickLink(outsideLink("/tela#secao"))).toBe(false);
    expect(dialog()).toBeNull();
  });

  it("Back asks and the address does not change; staying keeps everything", async () => {
    render(<Page />);
    type("a");
    await goBack();
    expect(dialog()!.textContent).toContain("Sair sem salvar?");
    expect(window.location.pathname).toBe("/tela");
    expect(router.seen).toEqual([]); // Next never knew
    await press("Continuar aqui");
    await goBack(); // and it asks again
    expect(dialog()).toBeTruthy();
    expect(window.location.pathname).toBe("/tela");
  });

  // Chrome may run the second Back before the return of the first; jsdom does
  // not, so the events come by hand here (the real ones, in tests/browser).
  it("a second Back before the return happens is brought back too", async () => {
    const go = vi.spyOn(window.history, "go").mockImplementation(() => {});
    const land = (path: string) =>
      act(async () => {
        window.history.replaceState(null, "", path);
        window.dispatchEvent(new PopStateEvent("popstate"));
      });
    render(<Page />);
    type("a");
    await land("/antes");
    await land("/inicio");
    expect(go.mock.calls).toEqual([[1], [1]]);
    await land("/tela");
    expect(go).toHaveBeenCalledTimes(2);
    expect(dialog()).toBeTruthy();
    await press("Continuar aqui");
    await land("/antes"); // guarded again
    expect(go).toHaveBeenCalledTimes(3);
    expect(dialog()).toBeTruthy();
    expect(router.seen).toEqual([]);
    go.mockRestore();
  });

  it("Back, then 'Sair sem salvar', really goes back", async () => {
    render(<Page />);
    type("a");
    await goBack();
    await press("Sair sem salvar");
    await vi.waitFor(() => expect(router.seen).toEqual(["/antes"]));
    expect(window.location.pathname).toBe("/antes");
  });

  it("a screen that opens another one asks too", async () => {
    render(<Page />);
    type("a");
    const go = vi.fn();
    await act(async () => leaveUnlessUnsaved(go));
    expect(go).not.toHaveBeenCalled();
    await press("Sair sem salvar");
    expect(go).toHaveBeenCalledTimes(1);
  });

  it("nothing is left behind when the screen closes", async () => {
    render(<Page />);
    type("a");
    cleanup();
    expect(browserWarns()).toBe(false);
    expect(await clickLink(outsideLink("/calendario"))).toBe(false);
    const go = vi.fn();
    leaveUnlessUnsaved(go);
    expect(go).toHaveBeenCalledTimes(1);
  });
});
