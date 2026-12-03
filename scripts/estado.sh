#!/usr/bin/env bash
# H7 · Estado entre corridas (HU-11 CA3), en la rama "estado" del mismo repo privado.
#   bash scripts/estado.sh traer    → baja data/jobs.json
#   bash scripts/estado.sh guardar  → lo sube
# La rama tiene siempre un solo commit: así no queda en el historial lo que el agente dejó de guardar
# (Get on Board pide sacar las ofertas cerradas) y main queda solo para el código.
set -euo pipefail

case "${1:-}" in
  traer)
    # Si GitHub no responde, esto corta la corrida. Tomarlo como "no hay estado" repetiría los emails y pisaría lo guardado.
    remota=$(git ls-remote --heads origin refs/heads/estado)
    if [ -z "$remota" ]; then
      echo "Todavía no hay estado guardado: es la primera corrida."
      exit 0
    fi
    git fetch --quiet --depth=1 origin refs/heads/estado
    mkdir -p data
    git show FETCH_HEAD:jobs.json > data/jobs.json
    echo "Estado recuperado: $(wc -c < data/jobs.json) bytes."
    ;;
  guardar)
    if [ ! -s data/jobs.json ]; then
      echo "No hay estado para guardar."
      exit 0
    fi
    blob=$(git hash-object -w --no-filters data/jobs.json)
    arbol=$(printf '100644 blob %s\tjobs.json\n' "$blob" | git mktree)
    commit=$(git -c user.name="agente-ofertas" -c user.email="agente-ofertas@users.noreply.github.com" \
      commit-tree "$arbol" -m "Estado del $(date -u +%Y-%m-%dT%H:%MZ)")
    git push --quiet --force origin "$commit:refs/heads/estado"
    echo "Estado guardado en la rama estado."
    ;;
  *)
    echo "Uso: bash scripts/estado.sh traer|guardar" >&2
    exit 2
    ;;
esac
