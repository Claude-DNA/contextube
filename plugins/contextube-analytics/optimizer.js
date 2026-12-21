(() => {
  const panel = document.getElementById("ctx-review-edits");
  if (!panel) return;
  const input = panel.querySelector("input"),
    list = panel.querySelector("div"),
    notice = panel.querySelector("p");
  const fields = new Map(
    Object.entries({
      delivery: "Delivery",
      warranty: "Warranty",
      returns: "Returns",
      suits: "Intended users",
      solves: "Use cases",
      avoid_if: "Limitations",
      reference: "Reference notes",
    }),
  );
  const manual = new Map(
    Object.entries({
      sku: "SKU",
      description: "Description",
      summary: "Short description",
      specifications: "Attributes",
    }),
  );
  input.addEventListener("change", async () => {
    list.replaceChildren();
    const file = input.files[0];
    if (!file) return;
    input.disabled = true;
    try {
      if (file.size > 10 * 1024 * 1024) throw Error("File exceeds 10 MB.");
      const report = JSON.parse(await file.text());
      if (
        report.format !== "contextube-edits/1" ||
        report.demo !== false ||
        !Array.isArray(report.edits) ||
        report.edits.length > 5000
      )
        throw Error("Choose an approved edits file from Merchant Analytics.");
      if (!report.storeId || report.storeId !== panel.dataset.store)
        throw Error("Use a fresh analytics export from this store.");
      const matches = report.edits.filter(
        (e) => e.id === panel.dataset.product,
      );
      const seen = new Set();
      for (const { field, value } of matches) {
        if (
          seen.has(field) ||
          (!fields.has(field) && !manual.has(field)) ||
          typeof value !== "string" ||
          !value.trim() ||
          value.length > (field === "reference" ? 12000 : 500) ||
          /[<>\x00-\x08]/.test(value)
        )
          throw Error("Invalid or duplicate product field.");
        seen.add(field);
      }
      notice.textContent = matches.length
        ? "Check each value before applying. Existing text is protected. Save the product yourself when ready."
        : "No edits for this product ID. Variation-specific edits require separate review.";
      for (const { field, value } of matches) {
        const row = document.createElement("section");
        const title = document.createElement("strong"),
          copy = document.createElement("p");
        title.textContent = fields.get(field) || manual.get(field);
        copy.textContent = value;
        row.append(title, copy);
        const target =
          fields.has(field) &&
          document.querySelector(
            '#ctx-commerce textarea[name="ctx_' + field + '"]',
          );
        if (target && !target.value.trim()) {
          const use = document.createElement("button");
          use.type = "button";
          use.className = "button";
          use.textContent = "Apply to draft";
          use.addEventListener("click", () => {
            if (target.value.trim()) {
              use.textContent = "Existing value kept";
              use.disabled = true;
              return;
            }
            target.value = value;
            target.dispatchEvent(new Event("input", { bubbles: true }));
            target.dispatchEvent(new Event("change", { bubbles: true }));
            use.textContent = "Applied to draft";
            use.disabled = true;
          });
          row.append(use);
        } else {
          const hint = document.createElement("em");
          hint.textContent = target
            ? "Existing value kept."
            : "Review manually in the product editor.";
          row.append(hint);
        }
        list.append(row);
      }
    } catch (e) {
      list.replaceChildren();
      notice.textContent =
        e instanceof SyntaxError ? "Invalid JSON." : e.message;
    } finally {
      input.disabled = false;
      input.value = "";
    }
  });
})();
