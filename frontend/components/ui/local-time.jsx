"use client";
// A date in the VIEWER's time zone and locale, inside a Server Component page.
// The server cannot know the browser's time zone (in Docker it is UTC), so it renders an explicit UTC time;
// after hydration the browser replaces it with local time. The swap happens in an effect, so the first
// browser render matches the server HTML exactly (no hydration mismatch).
import { useEffect, useState } from "react";

const utc = (iso) => `${new Date(iso).toISOString().slice(0, 16).replace("T", " ")} UTC`;

export function LocalTime({ iso }) {
  const [text, setText] = useState(() => utc(iso));
  useEffect(() => setText(new Date(iso).toLocaleString()), [iso]);
  return <time dateTime={iso}>{text}</time>;
}
