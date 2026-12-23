/**
 * Makes a project diagram explorable. The page already contains the finished drawing and the
 * steps, so this only adds highlighting: hover a step to preview it, click to keep it, or play
 * all steps in order.
 */
customElements.define(
  "project-diagram",
  class ProjectDiagram extends HTMLElement {
    #steps = [];
    #picked = -1;
    #timer = null;
    #walk;
    #list;

    connectedCallback() {
      this.#list = this.querySelector(".steps");
      this.#steps = [...this.#list.querySelectorAll("button")];

      this.#walk = document.createElement("button");
      this.#walk.type = "button";
      this.#walk.className = "walk";
      this.#walk.addEventListener("click", () => (this.#timer ? this.#stop() : this.#play()));
      this.querySelector("h2").after(this.#walk);
      this.#labelWalk();

      const canHover = matchMedia("(hover: hover)").matches;
      this.#steps.forEach((button, i) => {
        button.setAttribute("aria-pressed", "false");
        button.addEventListener("click", () => {
          this.#stop();
          this.#pick(this.#picked === i ? -1 : i);
        });
        if (canHover) {
          button.addEventListener("pointerenter", () => !this.#timer && this.#show(i));
          button.addEventListener("pointerleave", () => !this.#timer && this.#show(this.#picked));
        }
      });
      this.addEventListener("keydown", (event) => {
        if (event.key !== "Escape") return;
        this.#stop();
        this.#pick(-1);
      });
    }

    disconnectedCallback() {
      clearTimeout(this.#timer);
    }

    #labelWalk() {
      this.#walk.textContent = this.#timer ? "Stop" : "Play steps";
      this.#walk.setAttribute("aria-pressed", String(Boolean(this.#timer)));
    }

    #play() {
      const next = (i) => {
        if (i >= this.#steps.length) {
          this.#stop();
          this.#pick(-1);
          return;
        }
        // Give longer explanations more time.
        const words = this.#steps[i].textContent.trim().split(/\s+/).length;
        this.#timer = setTimeout(() => next(i + 1), 1500 + words * 220);
        this.#pick(i);
      };
      next(0);
      this.#labelWalk();
    }

    #stop() {
      clearTimeout(this.#timer);
      this.#timer = null;
      this.#labelWalk();
    }

    #pick(i) {
      this.#picked = i;
      this.#steps.forEach((button, j) => button.setAttribute("aria-pressed", String(i === j)));
      this.#show(i);
      const item = this.#steps[i]?.parentElement;
      // On phones the steps scroll sideways. Scroll only the strip, never the page.
      if (item) this.#list.scrollTo({ left: item.offsetLeft - this.#list.offsetLeft - 16, behavior: "smooth" });
    }

    #show(i) {
      const step = this.#steps[i];
      this.toggleAttribute("data-step", Boolean(step));
      const nodes = new Set(step?.dataset.show.split(" "));
      const edges = step?.dataset.edges ? new Set(step.dataset.edges.split(" ")) : null;
      this.querySelectorAll(".node").forEach((node) => node.classList.toggle("on", nodes.has(node.dataset.id)));
      this.querySelectorAll(".edge").forEach((edge) => {
        const { from, to } = edge.dataset;
        const on = edges ? edges.has(`${from}>${to}`) : nodes.has(from) && nodes.has(to);
        edge.classList.toggle("on", on);
      });
    }
  }
);
