<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Compute invoice and quotation amount-column widths with the shared pure sizing helper and browser font measurements; reuse those pixel widths in print so each document fits its actual figures without altering other templates.
- Persist the explicit page-margin lock and document typography preferences in separate browser-storage keys after hydration; restore locked margins exactly without changing unlocked defaults.
- Keep delivery-note relationships on each delivery note and reuse the shared document dialog/sheet for printing; this avoids changing existing invoice, quotation, or statement layouts.
- Purchase Orders represent client PO/LPO references, not supplier purchasing or inventory; their project details prefill delivery notes.
- Copy source details with the pure delivery-note prefill helper so generated delivery quantities cannot mutate invoice or purchase-order items.
- Keep yearly exports separate from single-document print infrastructure; filter by record date before PDF generation, process bounded batches, and prepare a downloadable blob before the download click to preserve mobile browser activation.
