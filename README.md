# React + TypeScript + Vite

## Probar en un teléfono Android por USB

1. Activa **Opciones de desarrollador** y **Depuración USB** en el teléfono.
2. Conecta el teléfono por USB y acepta la autorización de depuración.
3. Comprueba la conexión:

   ```bash
   adb devices
   ```

4. Inicia la app desde esta carpeta:

   ```bash
   npm run dev:usb
   ```

5. Abre `http://localhost:5173` en el navegador del teléfono.

El comando configura el túnel USB con `adb reverse`, por lo que no hace falta usar la IP de la PC ni conectar ambos dispositivos a la misma red. Requiere tener instalado Android Platform Tools (`adb`).

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `tsrs` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
