package ir.ac.sharif.selab.web;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

// Plain unit test: no Spring context, no database.
class WhoamiControllerTest {

    private final WhoamiController controller = new WhoamiController("a1b2c3d");

    @Test
    void answerCarriesInstanceVersionAndDelay() throws Exception {
        WhoamiController.Whoami answer = controller.whoami(0);

        assertThat(answer.instance()).isNotBlank();
        assertThat(answer.version()).isEqualTo("a1b2c3d");
        assertThat(answer.delayMs()).isZero();
    }

    @Test
    void delayOutsideTheRangeIsRejected() {
        assertThatThrownBy(() -> controller.whoami(-1)).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> controller.whoami(10_001)).isInstanceOf(BadRequestException.class);
    }
}
