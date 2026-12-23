/**
 * Says how long ago something happened, worked out when the page is opened so it never goes stale.
 *
 *   <time-ago datetime="2025-07-20"></time-ago>   →   last year
 */
customElements.define(
  "time-ago",
  class TimeAgo extends HTMLElement {
    connectedCallback() {
      const [year, month, day] = this.getAttribute("datetime").split("-").map(Number);
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      // Never below zero: where it is still yesterday, a story from today shouldn't say "tomorrow".
      const days = Math.max(0, Math.round((today - new Date(year, month - 1, day)) / 864e5));
      const format = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
      const [amount, unit] =
        days < 7
          ? [days, "day"]
          : days < 31
            ? [Math.floor(days / 7), "week"]
            : days < 365
              ? [Math.max(1, Math.floor(days / 30.44)), "month"]
              : [Math.floor(days / 365.25) || 1, "year"];
      this.textContent = format.format(-amount, unit);
    }
  }
);
