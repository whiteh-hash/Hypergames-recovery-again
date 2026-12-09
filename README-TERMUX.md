# hyperGames Studio — Paquete Termux / Linux

Este archivo `.tar.gz` incluye el proyecto completo listo para ejecutarse en Termux (Android) o Linux:

- **Frontend Web Studio precompilado (`dist/`)**: interfaz completa para crear juegos, inspeccionar código y escenas `.tscn`, ver SVG, refinar proyectos, descargar `.zip` y publicar en GitHub.
- **Servidor Node/Express (`server.js`)**: sirve el frontend web y la API en el mismo puerto (`http://127.0.0.1:3000`).
- **Backend Python endurecido (`backend/`)**: servicio FastAPI original corregido (`godot_agent.py`, `jobs.py`, `main.py`, `providers.py`) e instalador específico `backend/install_termux.sh`.

## Uso rápido en Termux

```bash
tar -xzvf hypergames-studio-termux.tar.gz
cd hypergames-studio
bash install-termux.sh
bash start-termux.sh
```

Al arrancar verás en consola la dirección exacta para abrir el frontend en tu navegador:

```text
Abre en tu navegador: http://127.0.0.1:3000
```

Si quieres abrir el navegador automáticamente desde Termux (`Termux:API`):

```bash
bash start-termux.sh --open
```

Desde la pestaña **Integraciones** del frontend puedes conectar cualquier proveedor compatible con OpenAI (Groq, Mistral, OpenAI, DeepSeek, Ollama) y tu token de GitHub, o definir `GEMINI_API_KEY` en `.env`.
