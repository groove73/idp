package com.csr.idp.identity;

import com.csr.idp.identity.util.Argon2idHasher;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

public class Argon2idHasherTest {

    @Test
    public void testHashAndVerify() {
        String password = "SecretSecurePassword123!";
        String hash = Argon2idHasher.hash(password);
        
        assertNotNull(hash);
        assertTrue(hash.startsWith("$argon2id$v=19$m=65536,t=3,p=4$"));
        
        assertTrue(Argon2idHasher.verify(password, hash));
        assertFalse(Argon2idHasher.verify("wrong_password", hash));
    }
}
