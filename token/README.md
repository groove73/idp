# Token Service

CSR 차세대 IdP 플랫폼의 핵심 **토큰 전담 마이크로서비스(Token Service)** 입니다.
전통적인 비대칭 암호화 키 방식(RS256)과 차세대 양자 내성 암호 알고리즘(ML-DSA-65, Dilithium)을 결합한 **하이브리드 이중 서명(PQC Hybrid Signature)** 체계를 기반으로 JWT의 발급, 서명, 로테이션(JWKS), 세션 무효화 처리를 수행합니다.

---

## 핵심 기능 (Key Features)

1. **하이브리드 JWT 발급 및 서명 (RS256 + ML-DSA-65)**
   - Access Token: 유효기간 15분. 전통적인 RS256 서명과 더불어, PQC가 활성화되었을 때 ML-DSA-65로 JWT Payload를 2차 서명한 값(`pqc_sig`)을 JWS 헤더에 탑재합니다.
   - Refresh Token: 유효기간 30일. DB 조회 오버헤드를 유발하지 않도록 자체 검증 가능한 대칭/비대칭 서명 구조의 JWT 형식으로 교부합니다.
2. **실시간 세션 만료 및 RTR 검증 (Redis 연동)**
   - Redis를 캐싱 스토어로 연동하여 토큰 재사용(RTR, Refresh Token Rotation) 감지 및 강제 세션 블랙리스트 무효화 기능을 제공합니다.
3. **JWKS (JSON Web Key Set) 서버**
   - 타 마이크로서비스(Gateway, Auth Core 등)가 JWT 서명을 즉시 검증할 수 있도록 `/jwks` 및 `/.well-known/jwks.json` 규격의 REST API 엔드포인트를 노출합니다.
4. **gRPC 내부 서비스 인터페이스**
   - `TokenInternalService` 프로토콜 스펙을 구현하여 타 서비스 간 초고속 내부 통신(mTLS)을 지원합니다.

---

## 디렉토리 구조 (Project Structure)

```text
token/
├── src/
│   ├── main/
│   │   ├── java/com/csr/idp/token/
│   │   │   ├── crypto/          # RSA 및 ML-DSA 하이브리드 서명 구현 코어
│   │   │   ├── grpc/            # TokenInternalService gRPC 서버 구현
│   │   │   └── rest/            # JWKS 노출 REST 리소스
│   │   └── resources/
│   │       └── application.yaml # 애플리케이션 및 하이브리드 암호 설정 파일
│   └── test/
│       └── java/com/csr/idp/token/
│           ├── MockRedisProducer.java       # 유닛 테스트용 Mock Redis 프로듀서
│           ├── JwksResourceTest.java        # JWKS REST 엔드포인트 검증
│           ├── TokenInternalServiceTest.java # gRPC 토큰 발급/무효화 로직 검증
│           └── TokenServiceTest.java        # 하이브리드 토큰 발행/PQC 서명 무결성 검증
├── build.gradle.kts # 의존성 빌드 스크립트
└── README.md        # 본 문서
```

---

## 서비스 기동 및 테스트 방법 (Run & Test Guide)

### 1. 사전 요구사항
- **Java**: JDK 25 이상 설치 및 `JAVA_HOME` 설정
- **Gradle**: Gradle 8.x 이상 (프로젝트 루트의 `./gradlew` 래퍼 권장)

---

### 2. 서비스 기동 방법 (Running the Service)

#### 개발 모드 기동 (Quarkus Dev Mode)
핫 리로딩 및 개발자 콘솔이 활성화된 상태로 개발 서버를 구동합니다:
```bash
./gradlew :token:quarkusDev
```
- **REST API 포트**: `http://localhost:8084`
- **gRPC 서버 포트**: `localhost:9003`

#### 프로덕션 패키징 및 실행 (Production Build)
애플리케이션을 Runnable Jar 형태로 빌드하여 배포하는 방법입니다:
```bash
./gradlew :token:build
java -jar token/build/quarkus-app/quarkus-run.jar
```

---

### 3. 테스트 방법 (Testing the Service)

#### A. 자동화된 유닛 테스트 실행 (JUnit & Mockito)
로컬에 Docker나 Redis 기동이 필요 없는 독립적인 테스트 모드입니다. (인메모리 Mock Redis 연동이 테스트 소스 내에 자체 포함되어 있습니다.)
```bash
./gradlew :token:test
```
*테스트 리포트는 `token/build/reports/tests/test/index.html` 경로에서 HTML 포맷으로 조회 가능합니다.*

#### B. 통합 엔드포인트 수동 테스트 (Shell Script)
서버를 기동한 상태(`quarkusDev`)에서 외부 API와의 연동 정상 여부를 점검할 수 있는 테스트 스크립트를 제공합니다.

1. 개발 모드로 서버를 켭니다: `./gradlew :token:quarkusDev`
2. 별도의 터미널 창을 열고 스크립트를 수행합니다:
```bash
./token/test-endpoints.sh
```
이 스크립트는 다음 항목들을 차례대로 자동 점검합니다:
- **REST API**: HTTP GET `/jwks` 및 `/.well-known/jwks.json` 요청의 JSON 규격 무결성 및 공개키 포맷 검증.
- **gRPC API**: `grpcurl`을 이용한 `IssueInternalTokens` (토큰 발급) 및 `InvalidateUserSessions` (세션 무효화) 요청 전송 및 리턴값 확인.

---

## 설정 파일 (`application.yaml`)

```yaml
quarkus:
  http:
    port: 8084
  grpc:
    server:
      port: 9003
  redis:
    devservices:
      enabled: false  # 로컬 개발/테스트 시 내장 컨테이너 자동생성 방지
    hosts: redis://localhost:6379 # 실 운영 환경의 Redis 인프라 URL 주소

pqc:
  enabled: true  # 하이브리드 PQC(ML-DSA) 이중 서명 사용 유무 설정
  hybrid:
    algorithm: ML-DSA-65 # NIST 포스트 양자 암호 서명 표준 알고리즘
```

---

## gRPC 인터페이스 사양 (`internal_services.proto`)

```protobuf
service TokenInternalService {
  // 사용자의 고유 컨텍스트 기반 Access/Refresh 토큰 묶음 발행
  rpc IssueInternalTokens (TokenIssuanceRequest) returns (TokenIssuanceResponse);
  
  // 특정 사용자의 세션 즉각 블랙리스트 처리 및 무효화
  rpc InvalidateUserSessions (SessionInvalidateRequest) returns (SessionInvalidateResponse);
}
```
- **토큰 발행 요청 파라미터**: `user_id`, `client_id`, `scopes`
- **세션 무효화 요청 파라미터**: `user_id`, `reason_code`
