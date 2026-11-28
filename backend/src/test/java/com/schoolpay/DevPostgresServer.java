package com.schoolpay;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import java.io.File;
import java.sql.Connection;
import java.sql.Statement;

public class DevPostgresServer {
    public static void main(String[] args) throws Exception {
        System.out.println("Starting Embedded PostgreSQL 16 on port 5433 with persistent data dir...");
        File dataDir = new File(System.getProperty("user.home"), ".schoolpay-postgres-data");
        EmbeddedPostgres.Builder builder = EmbeddedPostgres.builder().setPort(5433);
        if (dataDir.exists()) {
            builder.setDataDirectory(dataDir);
        }
        EmbeddedPostgres pg = builder.start();
        
        try (Connection conn = pg.getPostgresDatabase().getConnection();
             Statement stmt = conn.createStatement()) {
            stmt.execute("SELECT 1 FROM pg_database WHERE datname = 'schoolpay'");
            boolean exists = false;
            try (var rs = stmt.getResultSet()) {
                if (rs != null && rs.next()) {
                    exists = true;
                }
            }
            if (!exists) {
                stmt.execute("CREATE DATABASE schoolpay;");
                System.out.println("Created database 'schoolpay' successfully!");
            } else {
                System.out.println("Database 'schoolpay' already exists.");
            }
        } catch (Exception e) {
            System.out.println("Database check/create note: " + e.getMessage());
        }
        
        System.out.println(">>> EMBEDDED_POSTGRES_READY_PORT_5433 <<<");
        Thread.currentThread().join();
    }
}
