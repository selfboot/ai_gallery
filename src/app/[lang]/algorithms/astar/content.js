"use client";

import React, { useState, useCallback, useRef } from "react";
import { Flag, X } from "lucide-react";
import { useI18n } from "@/app/i18n/client";
import Modal from "@/app/components/Modal";
import styles from "./board.module.css";

function defaultGridSize(viewportWidth) {
  // Keep the server-rendered reservation in board.module.css in sync.
  const available = viewportWidth < 768 ? viewportWidth - 20 : viewportWidth * 0.8 - 300;
  const width = Math.max(5, Math.floor(available / 40));
  return { width, height: Math.max(5, Math.floor(width * 0.75)) };
}

const AStarPathFind = () => {
  const { t } = useI18n();
  const GRID_MODES = [
    {
      id: "obstacle",
      name: t("set_obstacles"),
      color: "bg-gray-500 hover:bg-gray-700",
    },
    {
      id: "start",
      name: t("set_start_point"),
      color: "bg-blue-500 hover:bg-blue-700",
    },
    {
      id: "end",
      name: t("set_end_point"),
      color: "bg-red-500 hover:bg-red-700",
    },
  ];

  const [grid, setGrid] = useState([]);
  const gridSize = { width: grid[0]?.length ?? 0, height: grid.length };
  const [start, setStart] = useState(null);
  const [end, setEnd] = useState(null);
  const [path, setPath] = useState([]);
  const [mode, setMode] = useState(GRID_MODES[0]);
  const [isSearching, setIsSearching] = useState(false);
  const boardVersion = useRef(0);
  const searchSpeedRef = useRef(5);
  const [searchSpeedUI, setSearchSpeedUI] = useState(5);
  const [openSet, setOpenSet] = useState([]);
  const [closedSet, setClosedSet] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [modalContent, setModalContent] = useState("");

  const initializeGrid = useCallback((size, shouldSetInitialState = true) => {
    boardVersion.current++;
    setIsSearching(false);
    const newGrid = Array(size.height)
      .fill()
      .map((_, y) =>
        Array(size.width)
          .fill()
          .map((_, x) => ({
            x,
            y,
            f: 0,
            g: 0,
            h: 0,
            obstacle: false,
            parent: null,
          }))
      );

    if (shouldSetInitialState) {
      // Set start point to bottom-left corner
      const startX = 0;
      const startY = size.height - 1;
      setStart({ x: startX, y: startY });

      // Set end point to top-right corner
      const endX = size.width - 1;
      const endY = 0;
      setEnd({ x: endX, y: endY });

      // Randomly set 10 obstacles
      let obstaclesSet = 0;
      while (obstaclesSet < 10) {
        const randomX = Math.floor(Math.random() * size.width);
        const randomY = Math.floor(Math.random() * size.height);
        
        // Ensure obstacles are not set on start or end points
        if ((randomX !== startX || randomY !== startY) && 
            (randomX !== endX || randomY !== endY) && 
            !newGrid[randomY][randomX].obstacle) {
          newGrid[randomY][randomX].obstacle = true;
          obstaclesSet++;
        }
      }
    } else {
      setStart(null);
      setEnd(null);
    }

    setGrid(newGrid);
    setPath([]);
    setOpenSet([]);
    setClosedSet([]);
  }, []);

  const attachGrid = useCallback((element) => {
    if (!element) return;
    let width = window.innerWidth;
    initializeGrid(defaultGridSize(width));

    const handleResize = () => {
      if (width === window.innerWidth) return;
      width = window.innerWidth;
      initializeGrid(defaultGridSize(width));
    };
    window.addEventListener("resize", handleResize);
    return () => {
      boardVersion.current++;
      window.removeEventListener("resize", handleResize);
    };
  }, [initializeGrid]);

  const handleCellClick = (x, y) => {
    if (isSearching) return;
    if (mode.id === "obstacle") {
      const newGrid = [...grid];
      newGrid[y] = [...grid[y]];
      newGrid[y][x] = { ...grid[y][x], obstacle: !grid[y][x].obstacle };
      setGrid(newGrid);
    } else if (mode.id === "start") {
      setStart({ x, y });
    } else if (mode.id === "end") {
      setEnd({ x, y });
    }
  };

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const heuristic = (a, b) => {
    // Manhattan distance
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  };

  const getNeighbors = (node, nodes) => {
    const neighbors = [];
    const { x, y } = node;
    if (x > 0) neighbors.push(nodes[y][x - 1]);
    if (x < gridSize.width - 1) neighbors.push(nodes[y][x + 1]);
    if (y > 0) neighbors.push(nodes[y - 1][x]);
    if (y < gridSize.height - 1) neighbors.push(nodes[y + 1][x]);
    return neighbors.filter((n) => !n.obstacle);
  };

  const reconstructPath = (node) => {
    let current = node;
    const path = [];
    while (current.parent) {
      path.unshift([current.x, current.y]);
      current = current.parent;
    }
    path.unshift([start.x, start.y]);
    return path;
  };

  const astar = async () => {
    if (!start || !end) {
      setModalContent(t("set_start_end_points"));
      setShowModal(true);
      return;
    }
    if (isSearching) return;
    setIsSearching(true);
    setPath([]);
    setOpenSet([]);
    setClosedSet([]);

    // A resize can replace the board while this search is asleep.
    const version = boardVersion.current;
    const nodes = grid.map(row => row.map(cell => ({ ...cell })));
    const startNode = nodes[start.y][start.x];
    const endNode = nodes[end.y][end.x];
    startNode.g = 0;
    startNode.h = heuristic(startNode, endNode);
    startNode.f = startNode.h;

    let openSet = [startNode];
    let closedSet = [];

    while (openSet.length > 0) {
      await sleep(1000 / searchSpeedRef.current);
      if (version !== boardVersion.current) return;

      let current = openSet.reduce((a, b) => (a.f < b.f ? a : b));
      if (current === endNode) {
        const finalPath = reconstructPath(current);
        setPath(finalPath);
        setIsSearching(false);
        setModalContent(t("path_found"));
        setShowModal(true);
        return;
      }

      openSet = openSet.filter((node) => node !== current);
      closedSet.push(current);

      for (let neighbor of getNeighbors(current, nodes)) {
        if (closedSet.includes(neighbor)) continue;

        const tentativeG = current.g + 1;

        if (!openSet.includes(neighbor)) {
          openSet.push(neighbor);
        } else if (tentativeG >= neighbor.g) {
          continue;
        }

        neighbor.parent = current;
        neighbor.g = tentativeG;
        neighbor.h = heuristic(neighbor, endNode);
        neighbor.f = neighbor.g + neighbor.h;
      }

      setOpenSet([...openSet]);
      setClosedSet([...closedSet]);
    }
    setModalContent(t("no_path_found"));
    setShowModal(true);
    setIsSearching(false);
  };

  const handleSizeChange = (key, value) => {
    initializeGrid({ ...gridSize, [key]: Math.max(5, parseInt(value, 10) || 5) });
  };

  const handleReset = () => {
    initializeGrid(gridSize, false);
    setMode(GRID_MODES[0]); // Reset to obstacle setting mode
  };

  const renderCell = (x, y) => {
    const isStart = start && start.x === x && start.y === y;
    const isEnd = end && end.x === x && end.y === y;
    const isObstacle = grid[y][x].obstacle;
    const isPath = path.some(([px, py]) => px === x && py === y);
    const isOpen = openSet.some((node) => node.x === x && node.y === y);
    const isClosed = closedSet.some((node) => node.x === x && node.y === y);

    let content = null;
    let cellClass =
      "w-[40px] h-[40px] border border-black flex items-center justify-center";

    if (isStart) {
      content = <Flag className="text-green-500" />;
      cellClass += " bg-green-100";
    } else if (isEnd) {
      content = <Flag className="text-red-500" />;
      cellClass += " bg-red-100";
    } else if (isObstacle) {
      content = <X className="text-gray-500" />;
      cellClass += " bg-gray-200";
    } else if (isPath) {
      cellClass += " bg-green-300";
    } else if (isOpen) {
      cellClass += " bg-yellow-100";
    } else if (isClosed) {
      cellClass += " bg-gray-200";
    }

    return (
      <div
        key={`${x},${y}`}
        className={cellClass}
        onClick={() => handleCellClick(x, y)}
        data-testid={`cell-${x}-${y}`}
      >
        {content}
      </div>
    );
  };

  return (
    <div className="flex flex-col lg:flex-row items-start mx-auto overflow-hidden min-h-[450px]">
      <div className="lg:w-4/5 w-full flex justify-center pr-4 lg:pr-12">
        <div className="max-w-full overflow-x-auto">
          <div
            ref={attachGrid}
            className={grid.length ? "grid" : styles.placeholder}
            style={grid.length ? { gridTemplateColumns: `repeat(${gridSize.width}, 40px)` } : undefined}
            aria-busy={!grid.length}
            data-testid="grid"
          >
            {grid.map((row, y) => row.map((_, x) => renderCell(x, y)))}
          </div>
        </div>
      </div>

      <div className="lg:w-1/5 w-full lg:mt-0 mt-8">
        <div className="w-full mb-4 space-y-4">
          <div className="flex flex-col mb-4">
            <div className="flex items-center mb-2">
              <label className="text-lg w-1/3">{t("grid_width")}</label>
              <input
                type="number"
                min="5"
                disabled={!grid.length || isSearching}
                value={gridSize.width || ""}
                onChange={(e) => handleSizeChange("width", e.target.value)}
                className="w-2/3 p-2 border border-gray-300 rounded"
                data-testid="grid-width-input"
              />
            </div>
            <div className="flex items-center mb-2">
              <label className="text-lg w-1/3">{t("grid_height")}</label>
              <input
                type="number"
                min="5"
                disabled={!grid.length || isSearching}
                value={gridSize.height || ""}
                onChange={(e) => handleSizeChange("height", e.target.value)}
                className="w-2/3 p-2 border border-gray-300 rounded"
                data-testid="grid-height-input"
              />
            </div>
            <div className="flex items-center">
              <span className="text-lg mr-4 flex-shrink-0 whitespace-nowrap w-1/3">{t("search_speed")}</span>
              <input
                type="range"
                min="1"
                max="20"
                value={searchSpeedUI}
                onChange={(e) => {
                  const newSpeed = Number(e.target.value);
                  setSearchSpeedUI(newSpeed);
                  searchSpeedRef.current = newSpeed;
                }}
                className="w-full"
                data-testid="search-speed-slider"
              />
            </div>
          </div>
          <div className="space-y-4">
            <button
              onClick={astar}
              className="px-4 py-2 bg-green-500 text-white rounded hover:bg-green-600 w-full"
              disabled={!grid.length || isSearching}
              data-testid="find-path-button"
            >
              {t("find_path")}
            </button>
            {GRID_MODES.map((gridMode) => (
              <button
                key={gridMode.id}
                onClick={() => setMode(gridMode)}
                className={`px-4 py-2 text-white rounded w-full ${gridMode.color} ${
                  mode.id === gridMode.id ? "ring-2 ring-offset-2 ring-blue-500" : ""
                }`}
                disabled={!grid.length || isSearching}
              >
                {gridMode.name}
              </button>
            ))}
            <button
              onClick={handleReset}
              className="px-4 py-2 bg-gray-500 text-white rounded hover:bg-gray-600 w-full"
              disabled={!grid.length || isSearching}
              data-testid="reset-grid-button"
            >
              {t("reset_grid")}
            </button>
          </div>
        </div>
      </div>

      <Modal isOpen={showModal} onClose={() => setShowModal(false)}>
        {modalContent}
      </Modal>
    </div>
  );
};

export default AStarPathFind;
