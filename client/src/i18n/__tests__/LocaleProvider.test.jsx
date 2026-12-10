import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import { LocaleProvider, useLocale } from "../LocaleProvider";
import hu from "../hu.json";
import en from "../en.json";

function Example() {
  const { messages, changeLanguage } = useLocale();
  return <button onClick={() => changeLanguage("en")}>{messages.nav.products}</button>;
}

afterEach(() => {
  localStorage.clear();
  document.documentElement.lang = "hu";
  jest.restoreAllMocks();
});

test("starts in Hungarian and persists a switch to English", () => {
  const view = render(<LocaleProvider><Example /></LocaleProvider>);
  expect(document.documentElement.lang).toBe("hu");
  fireEvent.click(screen.getByRole("button", { name: "Termékek" }));
  expect(document.documentElement.lang).toBe("en");
  expect(localStorage.getItem("techlines.language")).toBe("en");
  view.unmount();
  render(<LocaleProvider><Example /></LocaleProvider>);
  expect(screen.getByRole("button", { name: "Products" })).toBeVisible();
  expect(document.documentElement.lang).toBe("en");
});

test("continues to work if storage is blocked", () => {
  jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
  jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
  render(<LocaleProvider><Example /></LocaleProvider>);
  fireEvent.click(screen.getByRole("button", { name: "Termékek" }));
  expect(screen.getByRole("button", { name: "Products" })).toBeVisible();
  expect(document.documentElement.lang).toBe("en");
});

test("both languages include the same nonempty translation keys", () => {
  expect(Object.keys(en).sort()).toEqual(Object.keys(hu).sort());
  for (const section of Object.keys(hu)) {
    expect(Object.keys(en[section]).sort()).toEqual(Object.keys(hu[section]).sort());
    expect(Object.values(en[section]).every((text) => text.trim())).toBe(true);
    expect(Object.values(hu[section]).every((text) => text.trim())).toBe(true);
  }
});

test("dynamic translations use matching placeholder names", () => {
  const tokens = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
  for (const [key, text] of Object.entries(hu.ui)) {
    expect(tokens(en.ui[key])).toEqual(tokens(text));
  }
});
