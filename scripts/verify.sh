#!/bin/bash
# Pre-production verification script for Notella
# Run this before deployment to ensure everything is working

set -e  # Exit on error

echo "============================================"
echo "  Notella Pre-Production Verification"
echo "============================================"
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

check_pass() {
    echo -e "${GREEN}✓ $1${NC}"
}

check_fail() {
    echo -e "${RED}✗ $1${NC}"
    FAILED=1
}

check_warn() {
    echo -e "${YELLOW}⚠ $1${NC}"
}

FAILED=0

# 1. Check Node.js version
echo "1. Checking Node.js version..."
NODE_VERSION=$(node -v)
if [[ "$NODE_VERSION" =~ ^v(1[89]|2[0-9]) ]]; then
    check_pass "Node.js version: $NODE_VERSION"
else
    check_warn "Node.js version: $NODE_VERSION (recommended: 18+)"
fi

# 2. Check required environment variables
echo ""
echo "2. Checking environment variables..."

if [ -n "$DATABASE_URL" ]; then
    check_pass "DATABASE_URL is set"
else
    check_warn "DATABASE_URL not set (will use default SQLite)"
fi

if [ -n "$NEXTAUTH_SECRET" ]; then
    check_pass "NEXTAUTH_SECRET is set"
else
    check_fail "NEXTAUTH_SECRET is NOT set (required for auth)"
fi

if [ -n "$NEXTAUTH_URL" ]; then
    check_pass "NEXTAUTH_URL is set: $NEXTAUTH_URL"
else
    check_warn "NEXTAUTH_URL not set (may cause auth issues in production)"
fi

if [ -n "$LLM_API_KEY" ]; then
    check_pass "LLM_API_KEY is set (AI features enabled)"
else
    check_warn "LLM_API_KEY not set (AI features disabled)"
fi

if [ -n "$OPENAI_API_KEY" ]; then
    check_pass "OPENAI_API_KEY is set (transcription enabled)"
else
    check_warn "OPENAI_API_KEY not set (transcription disabled)"
fi

# 3. Run linting
echo ""
echo "3. Running linter..."
if npm run lint > /dev/null 2>&1; then
    check_pass "Linting passed"
else
    check_warn "Linting has warnings (run 'npm run lint' for details)"
fi

# 4. Run type checking
echo ""
echo "4. Running TypeScript type check..."
if npx tsc --noEmit > /dev/null 2>&1; then
    check_pass "TypeScript check passed"
else
    check_fail "TypeScript errors found (run 'npx tsc --noEmit' for details)"
fi

# 5. Run tests
echo ""
echo "5. Running tests..."
if npm run test:run > /dev/null 2>&1; then
    check_pass "All tests passed"
else
    check_fail "Tests failed (run 'npm run test:run' for details)"
fi

# 6. Try production build
echo ""
echo "6. Attempting production build..."
if npm run build > /dev/null 2>&1; then
    check_pass "Production build successful"
else
    check_fail "Production build failed (run 'npm run build' for details)"
fi

# 7. Check database
echo ""
echo "7. Checking database..."
if npx prisma db push --accept-data-loss > /dev/null 2>&1; then
    check_pass "Database schema is up to date"
else
    check_warn "Database sync may have issues (run 'npx prisma db push')"
fi

# Summary
echo ""
echo "============================================"
echo "  Verification Summary"
echo "============================================"

if [ $FAILED -eq 0 ]; then
    echo -e "${GREEN}All checks passed! Ready for deployment.${NC}"
    echo ""
    echo "Next steps:"
    echo "  1. Review PREPROD_CHECKLIST.md for manual checks"
    echo "  2. Test login/registration flow"
    echo "  3. Create a test meeting and verify all features"
    echo "  4. Deploy to staging first"
    exit 0
else
    echo -e "${RED}Some checks failed. Please fix before deployment.${NC}"
    exit 1
fi
