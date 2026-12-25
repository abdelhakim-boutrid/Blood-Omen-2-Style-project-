set -e
cd "$(dirname "$0")/.."
python src/sevran.py 2>&1 | grep -E '^(outfit|hair)|Error|rror:|line [0-9]' || true
python src/paint.py sevran 2>&1 | grep -E 'Error:|rror: |Traceback|line [0-9]+, in' || true
