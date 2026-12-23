/**
 * Groups stories by how long ago they were published: this week, last week, earlier this month,
 * last month, earlier this year, then one group per year. The groups are worked out when the page
 * is opened, so they stay right without rebuilding the site. Without JavaScript the list is grouped
 * by year.
 */
customElements.define(
  "story-list",
  class StoryList extends HTMLElement {
    connectedCallback() {
      const items = [...this.querySelectorAll("li")];
      const groups = Map.groupBy
        ? Map.groupBy(items, (item) => this.#group(item))
        : items.reduce((map, item) => {
            const key = this.#group(item);
            return map.set(key, [...(map.get(key) ?? []), item]);
          }, new Map());

      this.replaceChildren(
        ...[...groups].flatMap(([label, members]) => {
          const heading = document.createElement("h3");
          heading.className = "release-time";
          heading.textContent = label;
          const list = document.createElement("ul");
          list.className = "stories-list";
          list.append(...members);
          return [heading, list];
        })
      );
    }

    #group(item) {
      const [year, month, day] = item.querySelector("time").getAttribute("datetime").split("-").map(Number);
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const days = Math.round((today - new Date(year, month - 1, day)) / 864e5);
      if (days < 7) return "This week";
      if (days < 14) return "Last week";
      const months = (now.getFullYear() - year) * 12 + now.getMonth() - (month - 1);
      if (months === 0) return "Earlier this month";
      if (months === 1) return "Last month";
      if (year === now.getFullYear()) return "Earlier this year";
      return String(year);
    }
  }
);
