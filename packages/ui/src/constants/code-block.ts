import { createCssVariablesTheme } from "shiki";

/** Languages the highlighter loads. "text" renders without highlighting. */
export const CODE_LANGS = ["ts", "tsx", "bash", "json"] as const;

/** Token colours come from CSS variables in globals.css, so both themes follow the palette. */
export const CODE_THEME = createCssVariablesTheme({
  name: "mition",
  variablePrefix: "--shiki-",
  fontStyle: true,
});

/** Blocks longer than this get line numbers, unless they say otherwise. */
export const LINE_NUMBER_MIN_LINES = 3;
