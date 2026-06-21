package com.csr.idp.identity.util;

import org.bouncycastle.crypto.generators.Argon2BytesGenerator;
import org.bouncycastle.crypto.params.Argon2Parameters;
import java.security.SecureRandom;
import java.util.Base64;

public class Argon2idHasher {
    // OWASP recommendations: m=65536, t=3, p=4
    private static final int MEMORY = 65536;
    private static final int ITERATIONS = 3;
    private static final int PARALLELISM = 4;
    private static final int TAG_LENGTH = 32;
    private static final int SALT_LENGTH = 16;

    public static String hash(String password) {
        byte[] salt = new byte[SALT_LENGTH];
        new SecureRandom().nextBytes(salt);

        Argon2Parameters params = new Argon2Parameters.Builder(Argon2Parameters.ARGON2_id)
                .withVersion(Argon2Parameters.ARGON2_VERSION_13)
                .withIterations(ITERATIONS)
                .withMemoryAsKB(MEMORY)
                .withParallelism(PARALLELISM)
                .withSalt(salt)
                .build();

        Argon2BytesGenerator generator = new Argon2BytesGenerator();
        generator.init(params);
        byte[] result = new byte[TAG_LENGTH];
        generator.generateBytes(password.toCharArray(), result, 0, result.length);

        // Standard format: $argon2id$v=19$m=65536,t=3,p=4$salt$hash
        String b64Salt = Base64.getEncoder().withoutPadding().encodeToString(salt);
        String b64Hash = Base64.getEncoder().withoutPadding().encodeToString(result);

        return String.format("$argon2id$v=19$m=%d,t=%d,p=%d$%s$%s",
                MEMORY, ITERATIONS, PARALLELISM, b64Salt, b64Hash);
    }

    public static boolean verify(String password, String hash) {
        try {
            String[] parts = hash.split("\\$");
            if (parts.length != 6) {
                return false;
            }
            // parts[1] = "argon2id", parts[2] = "v=19", parts[3] = "m=65536,t=3,p=4", parts[4] = salt, parts[5] = hash
            String[] paramsParts = parts[3].split(",");
            int m = Integer.parseInt(paramsParts[0].split("=")[1]);
            int t = Integer.parseInt(paramsParts[1].split("=")[1]);
            int p = Integer.parseInt(paramsParts[2].split("=")[1]);

            byte[] salt = Base64.getDecoder().decode(parts[4]);
            byte[] expectedHash = Base64.getDecoder().decode(parts[5]);

            Argon2Parameters params = new Argon2Parameters.Builder(Argon2Parameters.ARGON2_id)
                    .withVersion(Argon2Parameters.ARGON2_VERSION_13)
                    .withIterations(t)
                    .withMemoryAsKB(m)
                    .withParallelism(p)
                    .withSalt(salt)
                    .build();

            Argon2BytesGenerator generator = new Argon2BytesGenerator();
            generator.init(params);
            byte[] result = new byte[expectedHash.length];
            generator.generateBytes(password.toCharArray(), result, 0, result.length);

            // Time-constant comparison
            int difference = 0;
            for (int i = 0; i < result.length; i++) {
                difference |= result[i] ^ expectedHash[i];
            }
            return difference == 0;
        } catch (Exception e) {
            return false;
        }
    }
}
