The files in sds/ are unmodified copies from https://github.com/figma/sds/tree/05525f75192a3aa5d5690c5e41277ebd19d2efe1/src (MIT, see sds/LICENSE).

- theme.css
- ui/primitives/{Button,Input,Text,Image}/*.css
- ui/compositions/Cards/cards.css

The React components themselves are not bundled. The canvas supplies the DOM structure, keyboard behavior and data bindings for these styles.

vercel/colors.css is Vercel's Next.js DevTools light theme, from https://github.com/vercel/next.js/blob/canary/packages/next/src/next-devtools/dev-overlay/styles/colors.css (Git blob 43bb149a71db8e2d564a5f7bb5f13605b7459f39). Only the :host selector changed, to .expert. MIT license in vercel/LICENSE.
