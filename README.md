# Agente de Búsqueda de Ofertas Laborales

Agente que busca, filtra y puntúa ofertas de trabajo de Producto (PM / PO) **remotas**, contra el perfil real del candidato, y entrega un resumen corto por email con las mejores oportunidades.

> El objetivo no es ver *más* ofertas, sino que las pocas horas semanales disponibles se usen en **aplicar bien** y no en filtrar.

## Estado

| Fase | Documento | Estado |
|---|---|---|
| 1. Problema | [docs/01-problema.md](docs/01-problema.md) | ✅ Definido |
| 2. Criterios de búsqueda y scoring | [docs/02-criterios-de-busqueda.md](docs/02-criterios-de-busqueda.md) | 🟡 Borrador |
| 3. Diseño técnico (fuentes, arquitectura, salida) | [docs/03-diseno-tecnico.md](docs/03-diseno-tecnico.md) | ✅ Aprobado |
| 4. Setup (LinkedIn, Gmail, Gemini) | [docs/04-setup.md](docs/04-setup.md) | 📋 Para hacer |
| 5. Implementación | — | ⏳ Pendiente |

Ideas y problemas fuera de alcance: [docs/backlog-futuro.md](docs/backlog-futuro.md)

## Enfoque

El proyecto sigue **Spec Driven Development**: primero se valida el problema con datos, después se especifica, y recién después se codea.
