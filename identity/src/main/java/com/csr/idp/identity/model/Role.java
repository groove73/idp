package com.csr.idp.identity.model;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;

@Entity
@Table(name = "roles")
public class Role extends PanacheEntityBase {

    @Id
    @Column(name = "name", length = 100)
    public String name;

    @Column(name = "description")
    public String description;

    public static Role findByName(String name) {
        return find("name", name).firstResult();
    }
}
