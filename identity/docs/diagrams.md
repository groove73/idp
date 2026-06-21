# Identity Service Diagrams

This document contains architectural diagrams (Class Diagram and Sequence Diagrams) for the **Identity Service**.

---

## 1. Class Diagram

The following diagram illustrates the relationship between REST resource controllers, persistence entities, and helper utilities.

```mermaid
classDiagram
    direction TB

    %% REST Resources
    class UserProfileResource {
        +createUser(CreateUserRequest) Response
        +getUser(UUID) Response
        +getUserByEmail(String) Response
        +updateUser(UUID, UpdateUserRequest) Response
        +deleteUser(UUID) Response
    }
    
    class RbacResource {
        +createRole(CreateRoleRequest) Response
        +listRoles() List~Role~
        +assignRole(UUID, AssignRoleRequest) Response
        +removeRole(UUID, String) Response
        +getUserRoles(UUID) List~String~
        +setAttribute(UUID, AttributeRequest) Response
        +getUserAttributes(UUID) List~UserAttribute~
        +checkPermission(UUID, String, String, String) Response
    }

    class AccountLinkingResource {
        +linkAccount(LinkAccountRequest) Response
        +getLinkedAccounts(UUID) List~SocialAccount~
        +socialLogin(SocialLoginRequest) Response
    }

    class ScimUserResource {
        +getUsers(String) Response
        +getUser(UUID) Response
        +createUser(CreateScimUserRequest) Response
        +updateUser(UUID, CreateScimUserRequest) Response
        +deleteUser(UUID) Response
    }

    %% Utility
    class Argon2idHasher {
        +hash(String) String
        +verify(String, String) boolean
    }

    %% JPA Entities
    class User {
        +UUID userId
        +String email
        +String passwordHash
        +String status
        +OffsetDateTime createdAt
        +OffsetDateTime updatedAt
        +findByEmail(String) User
    }

    class Role {
        +String name
        +String description
        +findByName(String) Role
    }

    class UserRole {
        +Long id
        +UUID userId
        +String roleName
        +findByUserId(UUID) List~UserRole~
    }

    class UserAttribute {
        +Long id
        +UUID userId
        +String attrKey
        +String attrValue
        +findByUserId(UUID) List~UserAttribute~
        +findByKey(UUID, String) UserAttribute
    }

    class SocialAccount {
        +UUID id
        +UUID userId
        +String provider
        +String providerUserId
        +OffsetDateTime createdAt
        +findByUserId(UUID) List~SocialAccount~
        +findByProvider(String, String) SocialAccount
    }

    %% Relationships
    UserProfileResource ..> User : manages
    UserProfileResource ..> Argon2idHasher : hashes via
    RbacResource ..> Role : manages
    RbacResource ..> UserRole : maps
    RbacResource ..> UserAttribute : attributes via
    AccountLinkingResource ..> SocialAccount : links
    AccountLinkingResource ..> User : resolves
    ScimUserResource ..> User : manages
    ScimUserResource ..> Argon2idHasher : hashes via

    User "1" *-- "0..*" UserRole : has roles
    User "1" *-- "0..*" UserAttribute : has attributes
    User "1" *-- "0..*" SocialAccount : has linked socials
    UserRole "0..*" o-- "1" Role : references
```

---

## 2. Sequence Diagrams

### A. User Registration Flow (with Argon2id Hashing)
This flow shows the encryption sequence when a client requests user creation.

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant UPR as UserProfileResource
    participant Hasher as Argon2idHasher
    participant User as User (Entity)
    database DB as PostgreSQL (csr_idp_core)

    Client->>UPR: POST /users (email, password)
    UPR->>Hasher: hash(password)
    Note over Hasher: Argon2id (m=65536, t=3, p=4)
    Hasher-->>UPR: password_hash
    UPR->>User: Create & set passwordHash
    UPR->>User: persist()
    User->>DB: INSERT INTO users
    DB-->>User: Row inserted (UUID generated)
    UPR-->>Client: 201 Created (User details without password)
```

### B. RBAC & ABAC Permission Check Flow
This flow shows the evaluation of permission mappings for both Role and Attribute conditions.

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant RR as RbacResource
    participant UR as UserRole
    participant UA as UserAttribute
    database DB as PostgreSQL (csr_idp_core)

    Client->>RR: GET /rbac/users/{userId}/check-permission?role=MANAGER&attrKey=clearance_level&attrValue=L3
    
    rect rgb(200, 220, 255)
        Note over RR, DB: RBAC Validation
        RR->>UR: findByUserId(userId)
        UR->>DB: SELECT * FROM user_roles WHERE user_id = ...
        DB-->>UR: List of UserRoles
        UR-->>RR: UserRoles (Check if MANAGER is present)
    end

    rect rgb(220, 240, 200)
        Note over RR, DB: ABAC Validation
        RR->>UA: findByKey(userId, "clearance_level")
        UA->>DB: SELECT * FROM user_attributes WHERE user_id = ... AND attr_key = 'clearance_level'
        DB-->>UA: UserAttribute
        UA-->>RR: Attribute value (Verify if it equals "L3")
    end

    RR-->>Client: 200 OK {"allowed": true}
```

### C. Social Account Linking Flow
This flow tracks how an external OAuth provider ID is registered against a local account.

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant ALR as AccountLinkingResource
    participant User as User
    participant Social as SocialAccount
    database DB as PostgreSQL (csr_idp_core)

    Client->>ALR: POST /social/link (userId, provider, providerUserId)
    ALR->>User: findById(userId)
    User->>DB: SELECT * FROM users WHERE user_id = ...
    DB-->>User: User profile
    
    ALR->>Social: findByProvider(provider, providerUserId)
    Social->>DB: SELECT * FROM social_accounts WHERE provider=... AND provider_user_id=...
    DB-->>Social: null (Available to link)
    
    ALR->>Social: Create & Link
    ALR->>Social: persist()
    Social->>DB: INSERT INTO social_accounts
    DB-->>Social: Row inserted
    ALR-->>Client: 201 Created (Link details)
```

### D. SCIM 2.0 Provisioning (Query and Create User)
This flow tracks external directories requesting list/create actions over standardized endpoints.

```mermaid
sequenceDiagram
    autonumber
    actor HRSystem as Client / HR Directory
    participant SUR as ScimUserResource
    participant User as User
    database DB as PostgreSQL (csr_idp_core)

    HRSystem->>SUR: GET /scim/v2/Users?filter=userName eq "bjensen@example.com"
    SUR->>User: findByEmail("bjensen@example.com")
    User->>DB: SELECT * FROM users WHERE email = ...
    DB-->>User: User object
    SUR-->>HRSystem: 200 OK (SCIM ListResponse with User metadata)
```
