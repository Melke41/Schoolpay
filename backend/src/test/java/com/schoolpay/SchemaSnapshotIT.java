package com.schoolpay;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.io.File;
import java.io.FileWriter;
import java.io.PrintWriter;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;

import static org.junit.jupiter.api.Assertions.assertTrue;

public class SchemaSnapshotIT extends AbstractPostgresIT {

    @Test
    @DisplayName("Generate complete schema snapshot of migrated database into docs/evidence/schema-snapshot.txt")
    void generateSchemaSnapshot() throws Exception {
        String baseUrl = AbstractPostgresIT.getJdbcUrl();
        String clusterUrl = baseUrl.substring(0, baseUrl.lastIndexOf("/") + 1);
        String snapshotDbName = "schoolpay_schema_snapshot";

        try (Connection rootConn = DriverManager.getConnection(clusterUrl + "postgres", "postgres", "postgres");
             Statement rootStmt = rootConn.createStatement()) {
            rootStmt.execute("DROP DATABASE IF EXISTS " + snapshotDbName);
            rootStmt.execute("CREATE DATABASE " + snapshotDbName);
        }

        String snapshotJdbcUrl = clusterUrl + snapshotDbName;

        // Run Flyway to migrate empty database to latest version
        Flyway flyway = Flyway.configure()
                .dataSource(snapshotJdbcUrl, "postgres", "postgres")
                .load();
        flyway.migrate();

        // Locate docs/evidence/schema-snapshot.txt
        File outputFile = new File("../docs/evidence/schema-snapshot.txt");
        if (!outputFile.getParentFile().exists()) {
            outputFile = new File("docs/evidence/schema-snapshot.txt");
        }
        outputFile.getParentFile().mkdirs();

        try (Connection conn = DriverManager.getConnection(snapshotJdbcUrl, "postgres", "postgres");
             Statement stmt = conn.createStatement();
             PrintWriter out = new PrintWriter(new FileWriter(outputFile))) {

            out.println("================================================================================");
            out.println("SCHOOLPAY DATABASE SCHEMA SNAPSHOT");
            out.println("Generated from clean Flyway migration on embedded PostgreSQL");
            out.println("================================================================================");
            out.println();

            // (a) information_schema.columns
            out.println("--------------------------------------------------------------------------------");
            out.println("(A) COLUMNS (information_schema.columns)");
            out.println("table_name | column_name | data_type | is_nullable | column_default");
            out.println("--------------------------------------------------------------------------------");
            String colSql = "SELECT table_name, column_name, data_type, is_nullable, column_default " +
                    "FROM information_schema.columns " +
                    "WHERE table_schema = 'public' AND table_name NOT IN ('flyway_schema_history') " +
                    "ORDER BY table_name, ordinal_position";
            try (ResultSet rs = stmt.executeQuery(colSql)) {
                while (rs.next()) {
                    out.printf("%s | %s | %s | %s | %s%n",
                            rs.getString("table_name"),
                            rs.getString("column_name"),
                            rs.getString("data_type"),
                            rs.getString("is_nullable"),
                            rs.getString("column_default"));
                }
            }
            out.println();

            // (b) Constraints with pg_get_constraintdef
            out.println("--------------------------------------------------------------------------------");
            out.println("(B) CONSTRAINTS (pg_constraint + pg_get_constraintdef)");
            out.println("table_name | constraint_name | constraint_type | definition");
            out.println("--------------------------------------------------------------------------------");
            String conSql = "SELECT conrelid::regclass::text AS table_name, conname, contype, pg_get_constraintdef(oid) AS def " +
                    "FROM pg_constraint " +
                    "WHERE connamespace = 'public'::regnamespace " +
                    "ORDER BY table_name, conname";
            try (ResultSet rs = stmt.executeQuery(conSql)) {
                while (rs.next()) {
                    out.printf("%s | %s | %s | %s%n",
                            rs.getString("table_name"),
                            rs.getString("conname"),
                            rs.getString("contype"),
                            rs.getString("def"));
                }
            }
            out.println();

            // (c) relname, relrowsecurity and policies
            out.println("--------------------------------------------------------------------------------");
            out.println("(C) ROW LEVEL SECURITY & POLICIES (pg_class + pg_policy)");
            out.println("relname | relrowsecurity | policy_name | cmd | qual");
            out.println("--------------------------------------------------------------------------------");
            String rlsSql = "SELECT c.relname, c.relrowsecurity, p.polname, p.polcmd, pg_get_expr(p.polqual, p.polrelid) AS qual " +
                    "FROM pg_class c " +
                    "JOIN pg_namespace n ON n.oid = c.relnamespace " +
                    "LEFT JOIN pg_policy p ON p.polrelid = c.oid " +
                    "WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname NOT IN ('flyway_schema_history') " +
                    "ORDER BY c.relname, p.polname";
            try (ResultSet rs = stmt.executeQuery(rlsSql)) {
                while (rs.next()) {
                    out.printf("%s | relrowsecurity=%b | policy=%s | cmd=%s | qual=%s%n",
                            rs.getString("relname"),
                            rs.getBoolean("relrowsecurity"),
                            rs.getString("polname"),
                            rs.getString("polcmd"),
                            rs.getString("qual"));
                }
            }
            out.println();

            // (d) Grants for schoolpay_app
            out.println("--------------------------------------------------------------------------------");
            out.println("(D) GRANTS FOR schoolpay_app (table_privileges & sequence_privileges)");
            out.println("table_name | privilege_type");
            out.println("--------------------------------------------------------------------------------");
            String grantSql = "SELECT table_name, privilege_type " +
                    "FROM information_schema.table_privileges " +
                    "WHERE grantee = 'schoolpay_app' AND table_schema = 'public' " +
                    "ORDER BY table_name, privilege_type";
            try (ResultSet rs = stmt.executeQuery(grantSql)) {
                while (rs.next()) {
                    out.printf("%s | %s%n",
                            rs.getString("table_name"),
                            rs.getString("privilege_type"));
                }
            }
            out.println();
        }

        assertTrue(outputFile.exists() && outputFile.length() > 0, "Snapshot file must be generated and non-empty");
        System.out.println("Schema snapshot written successfully to: " + outputFile.getAbsolutePath());
    }
}
