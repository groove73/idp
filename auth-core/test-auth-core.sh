#!/bin/bash
set -e

# ANSI color codes
GREEN='\033[0;32m'
RED='\033[0;31m'
NC='\033[0m' # No Color
BLUE='\033[0;34m'
YELLOW='\033[1;33m'

# Configuration
AUTH_CORE_URL=${1:-"http://localhost:8082"}
DB_USER="idp_admin"
DB_NAME="csr_idp_core"
TEST_CLIENT_ID="test-client"
TEST_CLIENT_SECRET="test-secret"
TEST_EMAIL="test-user@example.com"
TEST_PASSWORD="test-password"
TEST_REDIRECT_URI="http://localhost:8080/callback"
COOKIE_JAR=$(mktemp)

echo -e "${BLUE}=== Auth-Core Service Scenario Test ===${NC}"
echo -e "Target URL: ${YELLOW}${AUTH_CORE_URL}${NC}"

# Database function helper
run_sql() {
    local sql_query="$1"
    if command -v docker &> /dev/null && docker ps --filter "name=idp-postgres" --format '{{.Names}}' | grep -q "idp-postgres"; then
        docker exec -i idp-postgres psql -U "$DB_USER" -d "$DB_NAME" -c "$sql_query" > /dev/null 2>&1
    else
        psql -U "$DB_USER" -d "$DB_NAME" -c "$sql_query" > /dev/null 2>&1
    fi
}

# 1. Database Setup
echo -e "\n${BLUE}[Setup] Preparing test data in PostgreSQL...${NC}"

# Setup Client
run_sql "INSERT INTO oauth_clients (client_id, client_secret_hash, client_name, redirect_uris, allowed_scopes, token_settings) \
VALUES ('$TEST_CLIENT_ID', '$TEST_CLIENT_SECRET', 'Test Client', ARRAY['$TEST_REDIRECT_URI'], ARRAY['openid', 'profile'], '{\"accessTokenTtl\": 3600, \"refreshTokenTtl\": 86400}'::jsonb) \
ON CONFLICT (client_id) DO UPDATE SET client_secret_hash = EXCLUDED.client_secret_hash, redirect_uris = EXCLUDED.redirect_uris, allowed_scopes = EXCLUDED.allowed_scopes;"

# Setup User
run_sql "INSERT INTO users (user_id, email, password_hash, status) \
VALUES ('d3b07384-d113-49c3-a55e-de2900b294e6', '$TEST_EMAIL', '$TEST_PASSWORD', 'ACTIVE') \
ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash;"

echo -e "${GREEN}✓ Test user and client configured successfully.${NC}"

# 2. PKCE Setup
# Generate Code Verifier (random string, unpadded base64url)
CODE_VERIFIER=$(openssl rand -base64 32 | tr -d '=' | tr '/+' '_-')
# Generate Code Challenge (SHA-256 of verifier, base64url encoded)
CODE_CHALLENGE=$(echo -n "$CODE_VERIFIER" | openssl dgst -binary -sha256 | openssl base64 | tr -d '=' | tr '/+' '_-')

echo -e "PKCE Verifier: ${YELLOW}$CODE_VERIFIER${NC}"
echo -e "PKCE Challenge: ${YELLOW}$CODE_CHALLENGE${NC}"

# 3. GET /authorize
echo -e "\n${BLUE}[Step 1] Requesting login page (GET /authorize)...${NC}"
AUTH_RESPONSE=$(curl -s -w "%{http_code}" -o /tmp/auth_page.html \
  "${AUTH_CORE_URL}/authorize?client_id=${TEST_CLIENT_ID}&redirect_uri=${TEST_REDIRECT_URI}&scope=openid%20profile&state=xyz123&code_challenge=${CODE_CHALLENGE}&code_challenge_method=S256")

if [ "$AUTH_RESPONSE" -eq 200 ]; then
    if grep -q "CSR IDP" /tmp/auth_page.html; then
        echo -e "${GREEN}✓ GET /authorize succeeded. Login page rendered.${NC}"
    else
        echo -e "${RED}✗ GET /authorize returned HTML, but CSR IDP logo not found.${NC}"
        exit 1
    fi
else
    echo -e "${RED}✗ GET /authorize failed with HTTP status: $AUTH_RESPONSE${NC}"
    exit 1
fi

# 4. POST /authorize (Login Submission)
echo -e "\n${BLUE}[Step 2] Submitting login credentials (POST /authorize)...${NC}"
LOGIN_RESPONSE=$(curl -s -i -c "$COOKIE_JAR" \
  -d "email=${TEST_EMAIL}" \
  -d "password=${TEST_PASSWORD}" \
  -d "client_id=${TEST_CLIENT_ID}" \
  -d "redirect_uri=${TEST_REDIRECT_URI}" \
  -d "scope=openid%20profile" \
  -d "state=xyz123" \
  -d "code_challenge=${CODE_CHALLENGE}" \
  "${AUTH_CORE_URL}/authorize")

# Parse Redirect Location
REDIRECT_LOCATION=$(echo "$LOGIN_RESPONSE" | grep -i "^location:" | awk '{print $2}' | tr -d '\r')
HTTP_STATUS=$(echo "$LOGIN_RESPONSE" | grep "^HTTP/" | tail -n1 | awk '{print $2}')

if [[ "$HTTP_STATUS" -ne 303 ]] && [[ "$HTTP_STATUS" -ne 302 ]]; then
    echo -e "${RED}✗ POST /authorize failed. Expected HTTP 302/303, got $HTTP_STATUS${NC}"
    echo "$LOGIN_RESPONSE"
    exit 1
fi

echo -e "Redirect Location: ${YELLOW}$REDIRECT_LOCATION${NC}"

# Parse Auth Code from Redirect URL
AUTH_CODE=$(echo "$REDIRECT_LOCATION" | grep -oE "code=[^&]+" | cut -d'=' -f2)
if [ -z "$AUTH_CODE" ]; then
    echo -e "${RED}✗ Authorization code not found in redirect URL.${NC}"
    exit 1
fi

echo -e "${GREEN}✓ Login succeeded. Auth Code obtained: ${YELLOW}$AUTH_CODE${NC}"

# 5. POST /token (Token Exchange)
echo -e "\n${BLUE}[Step 3] Exchanging Auth Code for Tokens (POST /token)...${NC}"
TOKEN_RESPONSE=$(curl -s -w "\nHTTP_STATUS:%{http_code}" \
  -d "grant_type=authorization_code" \
  -d "client_id=${TEST_CLIENT_ID}" \
  -d "code=${AUTH_CODE}" \
  -d "redirect_uri=${TEST_REDIRECT_URI}" \
  -d "code_verifier=${CODE_VERIFIER}" \
  "${AUTH_CORE_URL}/token")

TOKEN_BODY=$(echo "$TOKEN_RESPONSE" | sed '/HTTP_STATUS:/d')
TOKEN_STATUS=$(echo "$TOKEN_RESPONSE" | grep "HTTP_STATUS:" | cut -d':' -f2)

if [ "$TOKEN_STATUS" -ne 200 ]; then
    echo -e "${RED}✗ POST /token failed with HTTP status: $TOKEN_STATUS${NC}"
    echo "Response: $TOKEN_BODY"
    exit 1
fi

echo -e "Token Response Body: ${YELLOW}$TOKEN_BODY${NC}"

# Check for access token
if echo "$TOKEN_BODY" | grep -q "access_token"; then
    echo -e "${GREEN}✓ Access Token generated successfully!${NC}"
else
    echo -e "${RED}✗ Access Token not found in response.${NC}"
    exit 1
fi

# 6. Teardown
echo -e "\n${BLUE}[Teardown] Cleaning up test data from PostgreSQL...${NC}"
run_sql "DELETE FROM oauth_clients WHERE client_id = '$TEST_CLIENT_ID';"
run_sql "DELETE FROM users WHERE email = '$TEST_EMAIL';"
rm -f "$COOKIE_JAR" /tmp/auth_page.html

echo -e "${GREEN}✓ Cleanup complete.${NC}"
echo -e "\n${GREEN}=== ALL TESTS PASSED SUCCESSFULLY ===${NC}"
