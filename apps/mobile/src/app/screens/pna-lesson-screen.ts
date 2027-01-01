import {
  generateLesson,
  generateQuiz,
  lessonTaskKey,
  markLesson,
  quizTaskKey,
  submitQuiz,
} from "@pna/app";
import {
  attemptsOfLesson,
  findProgramOfLesson,
  lessonContentOf,
  programLessons,
  quizOfLesson,
  type Answers,
  type LessonId,
  type LessonStatus,
} from "@pna/core";
import { baseCss, pageCss, routeHref } from "@pna/ui";
import { css, html } from "lit";
import { ConnectedElement } from "../context.js";
import { close, goBack, navigate } from "../router.js";
import "@pna/ui";

/** One session: the lecture, then the self-check. */
export class PnaLessonScreen extends ConnectedElement {
  static override properties = {
    lessonId: { type: String },
    quiz: { type: Boolean },
    _result: { state: true },
  };

  declare lessonId: LessonId;
  /** The self-check is open instead of the lecture (`#/l/<id>/quiz`). */
  declare quiz: boolean;
  private declare _result: ReturnType<typeof submitQuiz> | null;

  constructor() {
    super();
    this.quiz = false;
    this._result = null;
  }

  static override styles = [
    baseCss,
    pageCss,
    css`
      :host {
        display: block;
      }
    `,
  ];

  /** A quiz opened afresh — by a tap, a link or a reload — starts unanswered and is written if missing. */
  override updated(changed: Map<string, unknown>): void {
    if (!changed.has("lessonId") && !changed.has("quiz")) return;
    this._result = null;
    if (this.quiz && !quizOfLesson(this.ctx.store.getState(), this.lessonId) && !this.isBusy(quizTaskKey(this.lessonId))) {
      void generateQuiz(this.ctx, this.lessonId);
    }
  }

  private lecture(): string {
    return routeHref({ name: "lesson", lessonId: this.lessonId });
  }

  override render() {
    const state = this.ctx.store.getState();
    const program = findProgramOfLesson(state.programs, this.lessonId);
    const lesson = program && programLessons(program).find((l) => l.id === this.lessonId);

    if (!program || !lesson) {
      return html`
        <pna-app-bar heading="Занятие" canGoBack @go-back=${() => goBack()}></pna-app-bar>
        <main><ui-notice tone="error" message="Занятие не найдено"></ui-notice></main>
      `;
    }

    const content = lessonContentOf(state, this.lessonId) ?? null;
    const quiz = quizOfLesson(state, this.lessonId) ?? null;
    const lastAttempt = attemptsOfLesson(state, this.lessonId)[0] ?? null;

    return html`
      <pna-app-bar
        heading=${lesson.title}
        subtitle=${program.title}
        canGoBack
        @go-back=${() => {
          if (this.quiz) {
            close(this.lecture());
            return;
          }
          navigate(routeHref({ name: "program", programId: program.id }));
        }}
      >
        <ui-button
          slot="actions"
          size="sm"
          variant="ghost"
          @click=${() => {
            if (this.quiz) close(this.lecture());
            else navigate(routeHref({ name: "lesson", lessonId: this.lessonId, quiz: true }));
          }}
          >${this.quiz ? "К лекции" : "Тест"}</ui-button
        >
      </pna-app-bar>

      <main>
        ${this.quiz
          ? html`<pna-quiz-view
              .quiz=${quiz}
              .result=${this._result?.ok ? this._result.value.result : null}
              ?busy=${this.isBusy(quizTaskKey(this.lessonId))}
              .since=${this.taskSince(quizTaskKey(this.lessonId))}
              .steps=${this.taskSteps(quizTaskKey(this.lessonId), "quiz")}
              .error=${this.taskError(quizTaskKey(this.lessonId))}
              @quiz-generate=${() => {
                this._result = null;
                void generateQuiz(this.ctx, this.lessonId);
              }}
              @quiz-submit=${(e: CustomEvent<Answers>) => {
                this._result = submitQuiz(this.ctx, this.lessonId, e.detail);
              }}
              @quiz-retry=${() => {
                this._result = null;
              }}
            ></pna-quiz-view>`
          : html`<pna-lesson-view
              .lesson=${lesson}
              .content=${content}
              ?busy=${this.isBusy(lessonTaskKey(this.lessonId))}
              .since=${this.taskSince(lessonTaskKey(this.lessonId))}
              .steps=${this.taskSteps(lessonTaskKey(this.lessonId), "lesson")}
              .error=${this.taskError(lessonTaskKey(this.lessonId))}
              ?hasQuiz=${quiz !== null || lastAttempt !== null}
              @lesson-generate=${() => void generateLesson(this.ctx, this.lessonId)}
              @lesson-status=${(e: CustomEvent<LessonStatus>) =>
                markLesson(this.ctx, this.lessonId, e.detail)}
              @lesson-open=${(e: CustomEvent<LessonId>) =>
                navigate(routeHref({ name: "lesson", lessonId: e.detail }))}
              @quiz-open=${() => navigate(routeHref({ name: "lesson", lessonId: this.lessonId, quiz: true }))}
            ></pna-lesson-view>`}
      </main>
    `;
  }
}

customElements.define("pna-lesson-screen", PnaLessonScreen);
