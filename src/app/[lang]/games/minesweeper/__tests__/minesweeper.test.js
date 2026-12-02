/**
 * @jest-environment-options {"url":"https://gallery.selfboot.cn/en/games/minesweeper"}
 */
import { Children } from "react";
import Layout from "@/app/[lang]/layout";
import Minesweeper from "../content";
import { render, fireEvent, screen } from "@/app/test_utils";
import { __TEST_HOOKS__ } from "../content";

describe("Minesweeper", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    delete window.gtag;
    delete window.dataLayer;
  });

  it("queues one start per board even when the first reveal precedes the GA download", async () => {
    const layout = await Layout({ params: { lang: "en" } });
    const scripts = Children.toArray(layout.props.children)
      .flatMap(section => Children.toArray(section.props.children));
    const init = scripts.find(element => element.props?.id === "google-analytics-init");
    const library = scripts.find(element => element.props?.id === "google-analytics");
    expect(init.props.strategy).toBe("beforeInteractive");
    expect(library.props.strategy).toBe("lazyOnload");

    // Execute the actual inline bootstrap, leaving the external library unloaded.
    const bootstrap = document.createElement("script");
    bootstrap.textContent = init.props.children;
    document.head.appendChild(bootstrap);
    bootstrap.remove();
    expect(window.dataLayer.map(command => command[0])).toEqual(["js", "config"]);

    const { container } = render(<Minesweeper />);
    const board = container.querySelector("canvas");
    board.getBoundingClientRect = () => ({ left: 0, top: 0, width: board.width, height: board.height });
    const startEvents = () => window.dataLayer.filter(([command, name]) => command === "event" && name === "game_started");
    const corner = { clientX: 1, clientY: 1 };
    fireEvent.contextMenu(board, corner);
    fireEvent.click(board, corner);
    expect(startEvents()).toHaveLength(0);

    const center = { clientX: board.width / 2, clientY: board.height / 2 };
    fireEvent.click(board, center);
    fireEvent.click(board, center);
    expect(startEvents()).toHaveLength(1);
    expect(startEvents()[0][2]).toMatchObject({ game: "minesweeper", mode: "classic" });

    fireEvent.click(screen.getByRole("button", { name: /restart/i }));
    fireEvent.click(board, corner);
    expect(startEvents()).toHaveLength(2);
  });

  it("should load and apply saved difficulty settings on mount", async () => {
    localStorage.setItem(
      "minesweeper-difficulty",
      JSON.stringify({
        value: "medium",
        timestamp: Date.now(),
      })
    );
    render(<Minesweeper />);
    const gameInstance = __TEST_HOOKS__.getGameInstance();
    expect(gameInstance.rows).toBe(16);
    expect(gameInstance.cols).toBe(16);
    expect(gameInstance.mines).toBe(40);

    // localStorage.clear();
    // localStorage.setItem("minesweeper-difficulty", JSON.stringify("expert"));
    // render(<Minesweeper />);

    // const expertGame = __TEST_HOOKS__.getGameInstance();
    // expect(expertGame.rows).toBe(16);
    // expect(expertGame.cols).toBe(30);
    // expect(expertGame.mines).toBe(99);
  });

  // it("should persist difficulty changes and apply them on reload", async () => {
  //   const { container } = render(<Minesweeper />);

  //   // 初始应该是 Easy 难度
  //   expect(screen.getByRole("button", { name: /Easy/i })).toBeInTheDocument();
  //   let gameInstance = container.querySelector('[data-testid="minesweeper-game"]').__gameInstance;
  //   expect(gameInstance.rows).toBe(9);
  //   expect(gameInstance.cols).toBe(9);
  //   expect(gameInstance.mines).toBe(10);

  //   // 切换到 Medium 难度
  //   fireEvent.click(screen.getByRole("button", { name: /Easy/i }));
  //   fireEvent.click(screen.getByText("Medium"));

  //   // 验证本地存储已更新
  //   expect(JSON.parse(localStorage.getItem("minesweeper-difficulty"))).toBe("medium");

  //   // 模拟页面刷新
  //   rerender(<Minesweeper />);

  //   // 验证难度保持为 Medium
  //   expect(screen.getByRole("button", { name: /Medium/i })).toBeInTheDocument();

  //   // 验证游戏板尺寸符合中等难度
  //   const canvas = screen.getByRole("canvas");
  //   expect(canvas.width).toBe(16 * 40);
  //   expect(canvas.height).toBe(16 * 40);
  // });

  // it("should correctly apply autoFlag setting after reload", async () => {
  //   // 设置初始 autoFlag 为 true
  //   localStorage.setItem(
  //     "minesweeper-settings",
  //     JSON.stringify({
  //       rows: 9,
  //       cols: 9,
  //       mines: 10,
  //       autoFlag: true,
  //     })
  //   );

  //   const { rerender } = render(<Minesweeper />);

  //   // 验证 autoFlag 复选框被选中
  //   expect(screen.getByRole("checkbox", { name: /auto flag/i })).toBeChecked();

  //   // 模拟取消选中
  //   fireEvent.click(screen.getByRole("checkbox", { name: /auto flag/i }));

  //   // 验证设置已保存
  //   const savedSettings = JSON.parse(localStorage.getItem("minesweeper-settings"));
  //   expect(savedSettings.autoFlag).toBe(false);

  //   // 模拟页面刷新
  //   rerender(<Minesweeper />);

  //   // 验证设置保持为未选中状态
  //   expect(screen.getByRole("checkbox", { name: /auto flag/i })).not.toBeChecked();
  // });
});
