#!/usr/bin/env bash
set -o errexit

run_build() {
    pip install -r requirements.txt
    python manage.py collectstatic --no-input
}

run_deploy() {
    python manage.py migrate --no-input
    python manage.py cargar_datos_prueba
}

case "${1:-all}" in
    build)
        run_build
        ;;
    deploy)
        run_deploy
        ;;
    all)
        run_build
        run_deploy
        ;;
    *)
        printf 'Usage: %s [build|deploy|all]\n' "$0" >&2
        exit 2
        ;;
esac
