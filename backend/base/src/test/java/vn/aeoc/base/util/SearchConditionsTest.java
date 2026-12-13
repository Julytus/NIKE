package vn.aeoc.base.util;

import org.jooq.Condition;
import org.jooq.DSLContext;
import org.jooq.Field;
import org.jooq.SQLDialect;
import org.jooq.impl.DSL;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Plan sua-loi-csdl-tim-kiem §9: TC-14 — {@link SearchConditions#containsAny} tự escape ký tự đại diện {@code % _ !}.
 */
class SearchConditionsTest {

    private static final DSLContext MYSQL = DSL.using(SQLDialect.MYSQL);
    private static final Field<String> NAME = DSL.field("name", String.class);
    private static final Field<String> EMAIL = DSL.field("email", String.class);
    private static final Field<String> PHONE = DSL.field("phone", String.class);

    @Test
    void tc14_escapesWildcardsAndEscapeChar() {
        Condition condition = SearchConditions.containsAny("50%_x!", NAME);
        String sql = MYSQL.renderInlined(condition);

        assertThat(sql).containsIgnoringCase("escape '!'");
        assertThat(sql).contains("replace(replace(replace('50%_x!', '!', '!!'), '%', '!%'), '_', '!_')");
    }

    @Test
    void tc14_trimsKeyword() {
        Condition condition = SearchConditions.containsAny("  abc  ", NAME);
        String sql = MYSQL.renderInlined(condition);

        assertThat(sql).contains("'abc'").doesNotContain("  abc  ");
    }

    @Test
    void tc14_returnsNoConditionWhenKeywordNullOrBlank() {
        Condition nullCond = SearchConditions.containsAny(null, NAME);
        Condition blankCond = SearchConditions.containsAny("   ", NAME);

        assertThat(nullCond).isEqualTo(DSL.noCondition());
        assertThat(blankCond).isEqualTo(DSL.noCondition());
        assertThat(MYSQL.renderInlined(nullCond)).isIn("1 = 1", "true");
        assertThat(MYSQL.renderInlined(blankCond)).isIn("1 = 1", "true");
    }

    @Test
    void tc14_joinsMultipleFieldsWithOr() {
        Condition condition = SearchConditions.containsAny("nike", NAME, EMAIL, PHONE);
        String sql = MYSQL.renderInlined(condition);

        assertThat(sql).containsIgnoringCase(" or ");
        assertThat(sql).contains("name", "email", "phone");
    }
}
