#!/bin/bash

# Color codes for output
GREEN='\033[0;32m'
RED='\033[0;31m'
NC='\033[0m' # No Color
BLUE='\033[0;34m'

BASE_URL="http://localhost:8081"
EMAIL="scrip-test-$(date +%s)@example.com"
PASSWORD="SecurePass123!"
USER_ID=""

echo -e "${BLUE}=== Starting Identity Service API Integration Test ===${NC}"

# 1. User Profile: Create User
echo -e "\n${BLUE}[1/8] Registering new user...${NC}"
CREATE_RESP=$(curl -s -X POST "${BASE_URL}/users" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"${EMAIL}\",\"password\":\"${PASSWORD}\"}")

echo "Response: ${CREATE_RESP}"
USER_ID=$(echo "${CREATE_RESP}" | grep -o '"userId":"[^"]*' | grep -o '[^"]*$')

if [ -n "${USER_ID}" ]; then
  echo -e "${GREEN}✓ User created successfully with ID: ${USER_ID}${NC}"
else
  echo -e "${RED}✗ Failed to create user${NC}"
  exit 1
fi

# 2. User Profile: Retrieve User Profile
echo -e "\n${BLUE}[2/8] Fetching user profile by email...${NC}"
GET_RESP=$(curl -s -X GET "${BASE_URL}/users/email/${EMAIL}")
echo "Response: ${GET_RESP}"
if [[ "${GET_RESP}" == *"${USER_ID}"* ]]; then
  echo -e "${GREEN}✓ Successfully fetched matching user profile${NC}"
else
  echo -e "${RED}✗ Failed to fetch matching profile${NC}"
fi

# 3. RBAC: Create Role
echo -e "\n${BLUE}[3/8] Creating new role 'MANAGER'...${NC}"
ROLE_RESP=$(curl -s -X POST "${BASE_URL}/rbac/roles" \
  -H "Content-Type: application/json" \
  -d '{"name":"MANAGER","description":"Manager level role"}')
echo "Response: ${ROLE_RESP}"
if [[ "${ROLE_RESP}" == *"MANAGER"* ]]; then
  echo -e "${GREEN}✓ Role created or already exists${NC}"
else
  echo -e "${RED}✗ Failed to create role${NC}"
fi

# 4. RBAC: Assign Role
echo -e "\n${BLUE}[4/8] Assigning role 'MANAGER' to user...${NC}"
ASSIGN_RESP=$(curl -s -X POST "${BASE_URL}/rbac/users/${USER_ID}/roles" \
  -H "Content-Type: application/json" \
  -d '{"roleName":"MANAGER"}')
echo "Response: ${ASSIGN_RESP}"
if [[ "${ASSIGN_RESP}" == *"MANAGER"* ]]; then
  echo -e "${GREEN}✓ Role assigned successfully${NC}"
else
  echo -e "${RED}✗ Failed to assign role${NC}"
fi

# 5. ABAC: Set User Attribute
echo -e "\n${BLUE}[5/8] Setting ABAC attribute 'clearance_level=L3' for user...${NC}"
ATTR_RESP=$(curl -s -X POST "${BASE_URL}/rbac/users/${USER_ID}/attributes" \
  -H "Content-Type: application/json" \
  -d '{"key":"clearance_level","value":"L3"}')
echo "Response: ${ATTR_RESP}"
if [[ "${ATTR_RESP}" == *"clearance_level"* ]]; then
  echo -e "${GREEN}✓ User attribute set successfully${NC}"
else
  echo -e "${RED}✗ Failed to set attribute${NC}"
fi

# 6. RBAC & ABAC: Verify Permission Checks
echo -e "\n${BLUE}[6/8] Running RBAC + ABAC permission verification...${NC}"
CHECK_RESP=$(curl -s -X GET "${BASE_URL}/rbac/users/${USER_ID}/check-permission?role=MANAGER&attrKey=clearance_level&attrValue=L3")
echo "Response: ${CHECK_RESP}"
if [[ "${CHECK_RESP}" == *"\"allowed\":true"* ]]; then
  echo -e "${GREEN}✓ Permission check passed as expected${NC}"
else
  echo -e "${RED}✗ Permission check failed${NC}"
fi

# 7. Identity Federation: Link Social Account
echo -e "\n${BLUE}[7/8] Linking Google Account with user profile...${NC}"
LINK_RESP=$(curl -s -X POST "${BASE_URL}/social/link" \
  -H "Content-Type: application/json" \
  -d "{\"userId\":\"${USER_ID}\",\"provider\":\"google\",\"providerUserId\":\"google-oauth-id-12345\"}")
echo "Response: ${LINK_RESP}"
if [[ "${LINK_RESP}" == *"google"* ]]; then
  echo -e "${GREEN}✓ Social account linked successfully${NC}"
else
  echo -e "${RED}✗ Failed to link social account${NC}"
fi

# 8. SCIM 2.0: Fetch SCIM user info
echo -e "\n${BLUE}[8/8] Testing SCIM 2.0 User resource retrieve endpoint...${NC}"
SCIM_RESP=$(curl -s -X GET "${BASE_URL}/scim/v2/Users/${USER_ID}" \
  -H "Accept: application/scim+json")
echo "Response: ${SCIM_RESP}"
if [[ "${SCIM_RESP}" == *"urn:ietf:params:scim:schemas:core:2.0:User"* ]]; then
  echo -e "${GREEN}✓ SCIM API validation successful${NC}"
else
  echo -e "${RED}✗ SCIM API validation failed${NC}"
fi

echo -e "\n${GREEN}=== API Test Suite Finished ===${NC}"
