# finlayhurst.github.io

Personal academic website and CV for Finlay Hurst, built with plain HTML and CSS and hosted on GitHub Pages.

## Updating the CV and PDF

`cv/index.html` is the single source of truth for both the web CV and the downloadable PDF. After editing `cv/index.html`, regenerate `assets/pdf/Finlay_Hurst_CV.pdf` (and strip PDF metadata) with:

```bash
python3 scripts/build_cv_pdf.py
```
