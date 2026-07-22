(function () {
  "use strict";

  var fixturePicker = document.getElementById("fixture-picker");
  var narrowToggle = document.getElementById("narrow-toggle");
  var statusOutput = document.getElementById("prototype-status");
  var preview = document.getElementById("preview");
  var navigationRoot = document.getElementById("navigation-root");
  var stageTitle = document.getElementById("stage-title");

  if (!fixturePicker || !narrowToggle || !statusOutput || !preview || !navigationRoot) {
    return;
  }

  var ICONS = {
    home: "icon-home",
    folder: "icon-folder",
    file: "icon-file",
    link: "icon-link",
    tree: "icon-list-tree",
    chevronRight: "icon-chevron-right",
    chevronDown: "icon-chevron-down",
    arrowLeft: "icon-arrow-left",
    arrowRight: "icon-arrow-right",
    transfer: "icon-transfer",
    close: "icon-x"
  };

  function node(tagName, className, text) {
    var element = document.createElement(tagName);
    if (className) {
      element.className = className;
    }
    if (text !== undefined && text !== null) {
      element.textContent = text;
    }
    return element;
  }

  function icon(name, className) {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", className ? "icon " + className : "icon");
    svg.setAttribute("aria-hidden", "true");
    var use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", "#" + ICONS[name]);
    svg.appendChild(use);
    return svg;
  }

  function button(className, label) {
    var element = node("button", className);
    element.type = "button";
    if (label) {
      element.setAttribute("aria-label", label);
      element.title = label;
    }
    return element;
  }

  function transition(config) {
    return {
      id: config.id,
      type: config.type,
      label: config.label,
      sourceId: config.sourceId,
      targetId: config.targetId,
      sourceKind: config.sourceKind,
      targetKind: config.targetKind,
      viaLinkIds: config.viaLinkIds || [],
      directEntrySource: config.directEntrySource
    };
  }

  function station(config) {
    return {
      id: config.id,
      occurrenceId: config.occurrenceId || config.id,
      canonicalId: config.canonicalId || config.id,
      kind: config.kind,
      label: config.label,
      pageLabel: config.pageLabel,
      location: config.location,
      incoming: {
        type: config.incoming.type,
        label: config.incoming.label,
        sourceKind: config.incoming.sourceKind,
        targetKind: config.incoming.targetKind,
        transitionId: config.incoming.transitionId,
        viaLinkIds: config.incoming.viaLinkIds || [],
        directEntrySource: config.incoming.directEntrySource
      },
      qualifier: config.qualifier,
      unavailable: Boolean(config.unavailable)
    };
  }

  function route(config) {
    var stations = config.stations;
    var transitions = stations.slice(1).map(function (target, index) {
      var source = stations[index];
      return transition({
        id: target.incoming.transitionId || config.id + "-transition-" + String(index + 1).padStart(2, "0"),
        type: target.incoming.type,
        label: target.incoming.label,
        sourceId: source.id,
        targetId: target.id,
        sourceKind: target.incoming.sourceKind,
        targetKind: target.incoming.targetKind,
        viaLinkIds: target.incoming.viaLinkIds,
        directEntrySource: target.incoming.directEntrySource
      });
    });
    var uniqueStationIds = new Set(stations.map(function (item) { return item.canonicalId; }));
    return {
      id: config.id,
      source: config.source,
      targetMatch: config.targetMatch,
      stations: stations,
      transitions: transitions,
      stationCount: stations.length,
      canonicalStationCount: uniqueStationIds.size,
      stationOccurrenceCount: stations.length,
      transitionCount: transitions.length,
      cycleQualified: Boolean(config.cycleQualified),
      truncated: Boolean(config.truncated),
      noSavedPath: Boolean(config.noSavedPath),
      chaptered: Boolean(config.chaptered)
    };
  }

  var WORKSPACE = { id: "workspace-lattice", label: "My workspace" };
  var LOCATIONS = {
    dnd: [WORKSPACE, { id: "folder-dnd", label: "DnD" }],
    campaign: [WORKSPACE, { id: "folder-campaign", label: "Campaign notes" }],
    newNotes: [WORKSPACE, { id: "folder-new-notes", label: "New Notes" }],
    campaignNewNotes: [WORKSPACE, { id: "folder-campaign", label: "Campaign notes" }, { id: "folder-new-notes", label: "New Notes" }],
    goblinArrows: [WORKSPACE, { id: "folder-campaign", label: "Campaign notes" }, { id: "folder-goblin-arrows", label: "Goblin Arrows" }],
    reference: [WORKSPACE, { id: "folder-reference", label: "Reference" }, { id: "folder-geography", label: "Geography" }],
    swordCoast: [WORKSPACE, { id: "folder-dnd", label: "DnD" }, { id: "folder-sword-coast", label: "Sword Coast" }],
    chapterOne: [WORKSPACE, { id: "folder-campaign", label: "Campaign notes" }, { id: "folder-chapter-one", label: "Chapter 1" }],
    chapterTwo: [WORKSPACE, { id: "folder-campaign", label: "Campaign notes" }, { id: "folder-chapter-two", label: "Chapter 2" }],
    chapterThree: [WORKSPACE, { id: "folder-campaign", label: "Campaign notes" }, { id: "folder-chapter-three", label: "Chapter 3" }]
  };

  function incoming(type, config) {
    return Object.assign({ type: type }, config || {});
  }

  function currentLocator(currentId, currentLabel, pageLabel, immediateFolder, routes, options) {
    var settings = options || {};
    return {
      workspace: WORKSPACE,
      immediateFolder: immediateFolder,
      current: {
        id: currentId,
        kind: settings.kind || "note",
        label: currentLabel,
        pageLabel: pageLabel
      },
      breadcrumbAncestors: settings.breadcrumbAncestors || [],
      activeRouteId: routes.length ? routes[0].id : null
    };
  }

  var mixedStations = [
    station({
      id: "mixed-lost-mine",
      kind: "note",
      label: "Lost Mine of Phandelver",
      pageLabel: "Page 1",
      location: LOCATIONS.dnd,
      incoming: incoming("root", { label: "Trace root" })
    }),
    station({
      id: "mixed-part-one",
      kind: "note",
      label: "Part 1 Goblin Arrows",
      pageLabel: "Page 1",
      location: LOCATIONS.newNotes,
      incoming: incoming("saved-link", {
        label: "via “Goblin Arrows”",
        sourceKind: "text",
        targetKind: "page",
        transitionId: "mixed-transition-part-one",
        viaLinkIds: ["mixed-link-part-one"]
      })
    }),
    station({
      id: "mixed-sword-coast-folder",
      kind: "folder",
      label: "Sword Coast",
      pageLabel: "Folder",
      location: LOCATIONS.swordCoast,
      incoming: incoming("saved-link", {
        label: "Continue in folder",
        sourceKind: "page",
        targetKind: "folder",
        transitionId: "mixed-transition-folder",
        viaLinkIds: ["mixed-link-folder"]
      })
    }),
    station({
      id: "mixed-town-index",
      kind: "file",
      label: "Town Index",
      pageLabel: "Page",
      location: LOCATIONS.swordCoast,
      incoming: incoming("filesystem", {
        label: "Opened in folder",
        sourceKind: "folder",
        targetKind: "file",
        transitionId: "mixed-transition-file",
        directEntrySource: "explorer"
      })
    }),
    station({
      id: "mixed-phandalin",
      kind: "note",
      label: "Phandalin",
      pageLabel: "Page 1",
      location: LOCATIONS.newNotes,
      incoming: incoming("saved-link", {
        label: "Follow saved link",
        sourceKind: "file",
        targetKind: "page",
        transitionId: "mixed-transition-phandalin",
        viaLinkIds: ["mixed-link-phandalin"]
      })
    })
  ];

  var mixedAlternateStations = [
    mixedStations[0],
    mixedStations[1],
    station({
      id: "mixed-phandalin",
      kind: "note",
      label: "Phandalin",
      pageLabel: "Page 1",
      location: LOCATIONS.reference,
      incoming: incoming("saved-link", {
        label: "via “Phandalin”",
        sourceKind: "page",
        targetKind: "note",
        transitionId: "mixed-alt-transition-phandalin",
        viaLinkIds: ["mixed-alt-link-phandalin-a", "mixed-alt-link-phandalin-b"]
      }),
      qualifier: "2 parallel links"
    })
  ];

  var mixedCycleStations = [
    mixedStations[0],
    mixedStations[1],
    station({
      id: "mixed-lost-mine-cycle-occurrence",
      occurrenceId: "mixed-lost-mine-cycle-occurrence",
      canonicalId: "mixed-lost-mine",
      kind: "note",
      label: "Lost Mine of Phandelver",
      pageLabel: "Page 1",
      location: LOCATIONS.campaign,
      incoming: incoming("saved-link", {
        label: "via “Return to Lost Mine”",
        sourceKind: "page",
        targetKind: "note",
        transitionId: "mixed-cycle-transition-return",
        viaLinkIds: ["mixed-cycle-link-return"]
      }),
      qualifier: "Cycle revisit"
    }),
    station({
      id: "mixed-phandalin",
      kind: "note",
      label: "Phandalin",
      pageLabel: "Page 1",
      location: LOCATIONS.reference,
      incoming: incoming("saved-link", {
        label: "via “Phandalin”",
        sourceKind: "note",
        targetKind: "page",
        transitionId: "mixed-cycle-transition-phandalin",
        viaLinkIds: ["mixed-cycle-link-phandalin"]
      })
    })
  ];

  var seededStations = [
    station({
      id: "seeded-lost-mine",
      kind: "note",
      label: "Lost Mine",
      pageLabel: "Page 1",
      location: LOCATIONS.campaign,
      incoming: incoming("root", { label: "Seeded from saved ancestry" })
    }),
    station({
      id: "seeded-part-one",
      kind: "note",
      label: "Part 1",
      pageLabel: "Page 1",
      location: LOCATIONS.campaignNewNotes,
      incoming: incoming("saved-link", {
        label: "via “Part 1”",
        sourceKind: "text",
        targetKind: "page",
        transitionId: "seeded-transition-part-one",
        viaLinkIds: ["seeded-link-part-one"]
      })
    }),
    station({
      id: "seeded-sword-coast",
      kind: "note",
      label: "Sword Coast",
      pageLabel: "Page 1",
      location: LOCATIONS.reference,
      incoming: incoming("saved-link", {
        label: "via “Sword Coast”",
        sourceKind: "page",
        targetKind: "note",
        transitionId: "seeded-transition-sword-coast",
        viaLinkIds: ["seeded-link-sword-coast"]
      })
    }),
    station({
      id: "seeded-phandalin",
      kind: "note",
      label: "Phandalin",
      pageLabel: "Page 1",
      location: LOCATIONS.reference,
      incoming: incoming("saved-link", {
        label: "via “Phandalin”",
        sourceKind: "page",
        targetKind: "note",
        transitionId: "seeded-transition-phandalin",
        viaLinkIds: ["seeded-link-phandalin"]
      })
    })
  ];

  var seededAlternateStations = [
    seededStations[0],
    seededStations[1],
    station({
      id: "seeded-phandalin",
      kind: "note",
      label: "Phandalin",
      pageLabel: "Page 1",
      location: LOCATIONS.reference,
      incoming: incoming("saved-link", {
        label: "via “Phandalin”",
        sourceKind: "note",
        targetKind: "note",
        transitionId: "seeded-alt-transition-phandalin",
        viaLinkIds: ["seeded-alt-link-phandalin"]
      })
    })
  ];

  var unlinkedStations = [
    station({
      id: "unlinked-phandalin",
      kind: "note",
      label: "Phandalin",
      pageLabel: "Page 1",
      location: LOCATIONS.campaignNewNotes,
      incoming: incoming("root", { label: "Current location" })
    })
  ];

  function longStation(index, kind, label, pageLabel, location, incomingConfig) {
    return station({
      id: "long-station-" + String(index).padStart(2, "0"),
      kind: kind,
      label: label,
      pageLabel: pageLabel,
      location: location,
      incoming: incoming(incomingConfig.type, incomingConfig)
    });
  }

  var longStations = [
    longStation(1, "note", "Chapter 1 · The Hook", "Page 1", LOCATIONS.chapterOne, { type: "root", label: "Trace root" }),
    longStation(2, "note", "Chapter 1 · The Trail", "Page 1", LOCATIONS.chapterOne, { type: "saved-link", label: "via “The Hook”", sourceKind: "page", targetKind: "page", transitionId: "long-transition-02", viaLinkIds: ["long-link-02"] }),
    longStation(3, "note", "Chapter 1 · The First Clue", "Page 1", LOCATIONS.chapterOne, { type: "saved-link", label: "via “The Trail”", sourceKind: "page", targetKind: "page", transitionId: "long-transition-03", viaLinkIds: ["long-link-03"] }),
    longStation(4, "note", "Chapter 1 · The Fork", "Page 1", LOCATIONS.chapterOne, { type: "saved-link", label: "via “The First Clue”", sourceKind: "page", targetKind: "page", transitionId: "long-transition-04", viaLinkIds: ["long-link-04"] }),
    longStation(5, "folder", "Chapter 2 · The Road", "Folder", LOCATIONS.campaign, { type: "filesystem", label: "Opened in folder", sourceKind: "note", targetKind: "folder", transitionId: "long-transition-05", directEntrySource: "explorer" }),
    longStation(6, "file", "Chapter 2 · Waypoint.pdf", "PDF · page 4", LOCATIONS.chapterTwo, { type: "filesystem", label: "Opened from Explorer", sourceKind: "folder", targetKind: "file", transitionId: "long-transition-06", directEntrySource: "explorer" }),
    longStation(7, "note", "Chapter 2 · Camp Notes", "Page 2", LOCATIONS.chapterTwo, { type: "filesystem", label: "Opened from Explorer", sourceKind: "file", targetKind: "note", transitionId: "long-transition-07", directEntrySource: "explorer" }),
    longStation(8, "note", "Chapter 3 · The Gate", "Page 1", LOCATIONS.chapterThree, { type: "saved-link", label: "via “Camp Notes”", sourceKind: "page", targetKind: "page", transitionId: "long-transition-08", viaLinkIds: ["long-link-08"] }),
    longStation(9, "note", "Chapter 3 · The Crossing", "Page 1", LOCATIONS.chapterThree, { type: "saved-link", label: "via “The Gate”", sourceKind: "page", targetKind: "page", transitionId: "long-transition-09", viaLinkIds: ["long-link-09"] }),
    longStation(10, "note", "Chapter 3 · The Signal", "Page 1", LOCATIONS.chapterThree, { type: "saved-link", label: "via “The Crossing”", sourceKind: "page", targetKind: "page", transitionId: "long-transition-10", viaLinkIds: ["long-link-10"] }),
    longStation(11, "note", "Chapter 3 · The Witness", "Page 1", LOCATIONS.chapterThree, { type: "saved-link", label: "via “The Signal”", sourceKind: "page", targetKind: "page", transitionId: "long-transition-11", viaLinkIds: ["long-link-11"] }),
    longStation(12, "note", "Chapter 3 · The Vault", "Page 1", LOCATIONS.chapterThree, { type: "saved-link", label: "via “The Witness”", sourceKind: "page", targetKind: "page", transitionId: "long-transition-12", viaLinkIds: ["long-link-12"] }),
    longStation(13, "note", "Chapter 3 · Phandalin", "Page 1", LOCATIONS.chapterThree, { type: "saved-link", label: "via “The Vault”", sourceKind: "page", targetKind: "page", transitionId: "long-transition-13", viaLinkIds: ["long-link-13"] })
  ];

  var FIXTURES = {
    mixed: {
      id: "mixed",
      label: "Mixed rail switching",
      description: "Saved-link and filesystem transitions remain separate in one continuous fixture.",
      locator: currentLocator("mixed-phandalin", "Phandalin", "Page 1", { id: "folder-new-notes", label: "New Notes" }, [], {
        breadcrumbAncestors: [
          { id: "mixed-lost-mine", label: "Lost Mine of Phandelver" },
          { id: "mixed-part-one", label: "Part 1 Goblin Arrows" }
        ]
      }),
      candidateCount: 3,
      alternativesTruncated: false,
      routes: [],
      primaryStatus: "Mixed rail switching fixture: authored links, folder descent, and a saved-link return are all visible.",
      stations: mixedStations
    },
    seeded: {
      id: "seeded",
      label: "Direct entry, seeded ancestry",
      description: "A direct open still exposes the complete deterministic saved route.",
      locator: currentLocator("seeded-phandalin", "Phandalin", "Page 1", { id: "folder-geography", label: "Geography" }, []),
      candidateCount: 2,
      routes: [],
      primaryStatus: "Direct-entry fixture: dashboard, search, and explorer are omitted from the route while authored ancestry remains visible.",
      stations: seededStations
    },
    unlinked: {
      id: "unlinked",
      label: "Unlinked current note",
      description: "The route trigger remains available even without an inbound saved connection.",
      locator: currentLocator("unlinked-phandalin", "Phandalin", "Page 1", { id: "folder-new-notes", label: "New Notes" }, []),
      candidateCount: 0,
      routes: [],
      primaryStatus: "Unlinked fixture: the current note is shown with its filesystem home and no authored route.",
      stations: unlinkedStations
    },
    long: {
      id: "long",
      label: "Long chaptered route",
      description: "Earlier transition runs collapse into deterministic chapters while the current chapter stays readable.",
      locator: currentLocator("long-station-13", "Chapter 3 · Phandalin", "Page 1", { id: "folder-chapter-three", label: "Chapter 3" }, []),
      candidateCount: 1,
      routes: [],
      primaryStatus: "Long-route fixture: chapters are presentation-only and expand without changing the route model.",
      stations: longStations
    }
  };

  FIXTURES.mixed.routes = [
    route({ id: "mixed-followed", source: "current", targetMatch: "exact-page", stations: mixedStations }),
    route({ id: "mixed-saved-2", source: "saved", targetMatch: "note-generic", stations: mixedAlternateStations }),
    route({ id: "mixed-saved-3", source: "saved", targetMatch: "connected-note", cycleQualified: true, truncated: true, stations: mixedCycleStations })
  ];
  FIXTURES.seeded.routes = [
    route({ id: "seeded-primary", source: "seeded", targetMatch: "exact-page", stations: seededStations }),
    route({ id: "seeded-saved-2", source: "saved", targetMatch: "note-generic", stations: seededAlternateStations })
  ];
  FIXTURES.unlinked.routes = [
    route({ id: "unlinked-location", source: "current", targetMatch: "connected-note", noSavedPath: true, stations: unlinkedStations })
  ];
  FIXTURES.long.routes = [
    route({ id: "long-followed", source: "current", targetMatch: "exact-page", chaptered: true, stations: longStations })
  ];

  var state = {
    fixtureId: "mixed",
    open: true,
    narrow: false,
    selectedRouteIds: {
      mixed: "mixed-followed",
      seeded: "seeded-primary",
      unlinked: "unlinked-location",
      long: "long-followed"
    },
    expandedChapters: Object.create(null),
    expandedChapterPrefixes: Object.create(null)
  };

  function fixture() {
    return FIXTURES[state.fixtureId];
  }

  function selectedRoute() {
    var activeFixture = fixture();
    var selectedId = state.selectedRouteIds[state.fixtureId];
    return activeFixture.routes.find(function (item) { return item.id === selectedId; }) || activeFixture.routes[0];
  }

  function routeTargetLabel(routeValue) {
    if (routeValue.noSavedPath) {
      return "no saved route";
    }
    if (routeValue.targetMatch === "exact-page") {
      return "exact page";
    }
    if (routeValue.targetMatch === "note-generic") {
      return "note-wide";
    }
    return "connected note";
  }

  function routeOptionLabel(routeValue, index) {
    if (routeValue.noSavedPath) {
      return "Current location · no saved route";
    }
    if (routeValue.source === "current") {
      return "Followed journey";
    }
    var sourceLabel = routeValue.source === "seeded"
        ? "Current project path · seeded from saved ancestry"
        : routeValue.source === "followed"
          ? "Followed route"
          : "Saved route " + String(index + 1);
    var label = sourceLabel + " · " + routeTargetLabel(routeValue);
    if (routeValue.cycleQualified) label += " · cycle revisit";
    if (routeValue.truncated) label += " · safety limit";
    return label;
  }

  function routeTriggerLabel(routeValue, activeFixture) {
    var routeCount = activeFixture.candidateCount;
    var routeSuffix = routeCount === 0 ? "no saved routes" : String(routeCount) + (activeFixture.alternativesTruncated ? " or more" : "") + " saved routes";
    var stationWord = routeValue.stationCount === 1 ? "station" : "stations";
    var transitionWord = routeValue.transitionCount === 1 ? "transition" : "transitions";
    return "Open current path, " + String(routeValue.stationCount) + " " + stationWord + ", " + String(routeValue.transitionCount) + " " + transitionWord + ", " + routeSuffix;
  }

  function locationPath(stationValue) {
    return stationValue.location.map(function (item) { return item.label; }).join(" / ");
  }

  function kindLabel(kind) {
    if (kind === "saved-link") {
      return "Saved connection";
    }
    if (kind === "filesystem") {
      return "Filesystem";
    }
    return "Current location";
  }

  function stationIconName(stationValue) {
    if (stationValue.kind === "folder") {
      return "folder";
    }
    if (stationValue.kind === "file") {
      return "file";
    }
    return stationValue.incoming.type === "saved-link" ? "link" : "file";
  }

  function stationLane(routeValue, index) {
    var stationValue = routeValue.stations[index];
    if (stationValue.kind === "folder" || stationValue.incoming.type === "filesystem") {
      return "location";
    }
    if (stationValue.incoming.type === "root") {
      var hasSavedTransition = routeValue.transitions.some(function (item) { return item.type === "saved-link"; });
      return routeValue.noSavedPath || !hasSavedTransition ? "location" : "route";
    }
    return "route";
  }

  function transitionIconName(transitionValue) {
    return transitionValue.type === "saved-link" ? "link" : "folder";
  }

  function transitionDescription(transitionValue) {
    if (transitionValue.type === "saved-link") {
      return transitionValue.label || "Followed saved link";
    }
    return transitionValue.label || "Opened from Explorer";
  }

  function chapterTypeForStation(routeValue, index) {
    var stationValue = routeValue.stations[index];
    if (stationValue.incoming.type === "filesystem") {
      return "filesystem";
    }
    return "saved-link";
  }

  function chaptersForRoute(routeValue) {
    var chapters = [];
    routeValue.stations.forEach(function (stationValue, index) {
      var type = chapterTypeForStation(routeValue, index);
      var currentChapter = chapters[chapters.length - 1];
      if (!currentChapter || currentChapter.type !== type) {
        currentChapter = {
          id: routeValue.id + "-chapter-" + String(chapters.length + 1),
          type: type,
          indices: []
        };
        chapters.push(currentChapter);
      }
      currentChapter.indices.push(index);
    });
    return chapters;
  }

  function chapterStateKey(routeValue, chapter) {
    return state.fixtureId + ":" + routeValue.id + ":" + chapter.id;
  }

  function isChapterExpanded(routeValue, chapter) {
    var currentIndex = routeValue.stations.findIndex(function (item) { return item.id === fixture().locator.current.id; });
    if (chapter.indices.indexOf(currentIndex) !== -1) {
      return true;
    }
    return Boolean(state.expandedChapters[chapterStateKey(routeValue, chapter)]);
  }

  function chapterPrefixExpanded(routeValue, chapter) {
    return Boolean(state.expandedChapterPrefixes[chapterStateKey(routeValue, chapter)]);
  }

  function chapterLabel(chapter) {
    return chapter.type === "saved-link" ? "saved-link" : "filesystem";
  }

  function chapterSummaryText(routeValue, chapter) {
    var first = routeValue.stations[chapter.indices[0]];
    var last = routeValue.stations[chapter.indices[chapter.indices.length - 1]];
    var transitionCount = chapter.indices.filter(function (index) {
      return index > 0 && routeValue.stations[index].incoming.type === chapter.type;
    }).length;
    return String(chapter.indices.length) + " stations · " + String(transitionCount) + " transitions · " + first.label + " → " + last.label;
  }

  function setStatus(message) {
    statusOutput.textContent = message;
  }

  function nounCount(value, singular, plural) {
    return String(value) + " " + (value === 1 ? singular : plural);
  }

  function stationStatus(stationValue, isCurrent) {
    var prefix = isCurrent ? "Current station" : "Prototype station";
    return prefix + ': “' + stationValue.label + '” (' + kindLabel(stationValue.incoming.type) + "). No workspace action performed.";
  }

  function addStationStatusPills(copy, stationValue, isCurrent) {
    if (isCurrent) {
      copy.appendChild(node("span", "current-pill", "Current"));
    }
    if (stationValue.unavailable) {
      copy.appendChild(node("span", "qualifier-pill", "Unavailable"));
    }
    if (stationValue.qualifier) {
      copy.appendChild(node("span", "qualifier-pill", stationValue.qualifier));
    }
  }

  function stationDetail(stationValue) {
    return stationValue.label + (stationValue.pageLabel ? " · " + stationValue.pageLabel : "");
  }

  function buildLocationAttachment(stationValue) {
    var target = stationValue.location[stationValue.location.length - 1];
    var locationButton = button("location-attachment", "Open location " + locationPath(stationValue));
    locationButton.dataset.navigationKind = "location";
    locationButton.dataset.stationId = stationValue.id;
    locationButton.dataset.locationId = target.id;
    locationButton.appendChild(icon("folder"));
    var copy = node("span", "location-copy");
    copy.appendChild(node("strong", null, target.label));
    locationButton.appendChild(copy);
    return locationButton;
  }

  function buildRouteStation(stationValue, isCurrent) {
    var stationButton = button("route-station", stationStatus(stationValue, isCurrent));
    stationButton.dataset.navigationKind = "station";
    stationButton.dataset.stationId = stationValue.id;
    stationButton.dataset.stationKind = stationValue.kind;
    if (isCurrent) {
      stationButton.setAttribute("aria-current", "location");
    }
    stationButton.appendChild(icon("link"));
    var copy = node("span", "station-copy");
    copy.appendChild(node("strong", null, stationValue.label + (isCurrent && stationValue.pageLabel ? " · " + stationValue.pageLabel : "")));
    var targetLocation = stationValue.location[stationValue.location.length - 1];
    var routeLocation = stationValue.kind === "folder" && stationValue.location.length > 1
      ? stationValue.location[stationValue.location.length - 2]
      : targetLocation;
    copy.appendChild(node("small", "route-location", routeLocation.label + (stationValue.pageLabel ? " · " + stationValue.pageLabel : "")));
    addStationStatusPills(copy, stationValue, isCurrent);
    stationButton.appendChild(copy);
    if (stationValue.unavailable) {
      stationButton.disabled = true;
    }
    return stationButton;
  }

  function buildLocationStation(stationValue, isCurrent) {
    var stationButton = button("location-station", stationStatus(stationValue, isCurrent));
    stationButton.dataset.navigationKind = "station";
    stationButton.dataset.stationId = stationValue.id;
    stationButton.dataset.stationKind = stationValue.kind;
    if (isCurrent) {
      stationButton.setAttribute("aria-current", "location");
    }
    stationButton.appendChild(icon(stationIconName(stationValue)));
    var copy = node("span", "station-copy");
    var targetLocation = stationValue.location[stationValue.location.length - 1];
    var parentLocation = stationValue.location.length > 1 ? stationValue.location[stationValue.location.length - 2] : WORKSPACE;
    copy.appendChild(node("strong", null, stationValue.label));
    copy.appendChild(node("small", "filesystem-home", stationValue.kind === "folder"
      ? parentLocation.label
      : targetLocation.label + (stationValue.pageLabel ? " · " + stationValue.pageLabel : "")));
    addStationStatusPills(copy, stationValue, isCurrent);
    stationButton.appendChild(copy);
    if (stationValue.unavailable) {
      stationButton.disabled = true;
    }
    return stationButton;
  }

  function buildStationRow(routeValue, index) {
    var stationValue = routeValue.stations[index];
    var isCurrent = stationValue.id === fixture().locator.current.id && index === routeValue.stations.map(function (item) { return item.id; }).lastIndexOf(stationValue.id);
    var showsSavedNode = stationValue.incoming.type === "saved-link" || (stationValue.incoming.type === "root" && !routeValue.noSavedPath);
    var isJunction = showsSavedNode && stationValue.kind === "folder";
    var row = node("li", "weave-station " + (showsSavedNode ? "lane-route" : "lane-location") + (isJunction ? " lane-junction" : "") + (isCurrent ? " is-current" : ""));
    row.dataset.stationId = stationValue.id;
    row.dataset.current = isCurrent ? "true" : "false";
    row.dataset.stationIndex = String(index);

    var narrowIcon = node("span", "narrow-step-icon");
    narrowIcon.appendChild(icon(showsSavedNode ? "link" : stationIconName(stationValue)));
    row.appendChild(narrowIcon);

    row.appendChild(node("span", "step-number", String(index + 1)));

    var locationSlot = node("div", "location-slot");
    var routeSlot = node("div", "route-slot");
    var bridge = node("div", "attachment-bridge");
    bridge.appendChild(node("span", null, isJunction ? "Continue in folder" : ""));
    if (!showsSavedNode || isCurrent) bridge.classList.add("is-empty");

    var locationIndices = routeValue.stations.map(function (item, itemIndex) {
      var itemIsCurrent = item.id === fixture().locator.current.id && itemIndex === routeValue.stations.map(function (candidate) { return candidate.id; }).lastIndexOf(item.id);
      return itemIsCurrent ? -1 : itemIndex;
    }).filter(function (itemIndex) { return itemIndex >= 0; });
    var firstLocationIndex = locationIndices[0];
    var lastLocationIndex = locationIndices[locationIndices.length - 1];
    var transfersFromFilesystemAfter = index < routeValue.stations.length - 1
      && stationValue.incoming.type === "filesystem"
      && routeValue.stations[index + 1].incoming.type === "saved-link";
    if (transfersFromFilesystemAfter) {
      row.classList.add("saved-transfer-out");
      locationSlot.classList.add("saved-transfer-after");
    }
    if (index > firstLocationIndex && index <= lastLocationIndex) locationSlot.classList.add("connect-before");
    if (index >= firstLocationIndex && (index < lastLocationIndex || transfersFromFilesystemAfter)) locationSlot.classList.add("connect-after");
    var savedIndices = routeValue.stations.map(function (item, itemIndex) {
      return item.incoming.type === "saved-link" || item.incoming.type === "root" ? itemIndex : -1;
    }).filter(function (itemIndex) { return itemIndex >= 0; });
    var firstSavedIndex = savedIndices[0];
    var lastSavedIndex = savedIndices[savedIndices.length - 1];
    if (index > firstSavedIndex && index <= lastSavedIndex) routeSlot.classList.add("connect-before");
    if (index >= firstSavedIndex && index < lastSavedIndex) routeSlot.classList.add("connect-after");

    if (showsSavedNode) {
      if (!isCurrent) {
        locationSlot.appendChild(isJunction ? buildLocationStation(stationValue, false) : buildLocationAttachment(stationValue));
      }
      routeSlot.appendChild(buildRouteStation(stationValue, isCurrent));
      row.appendChild(locationSlot);
      row.appendChild(bridge);
      row.appendChild(routeSlot);
    } else {
      locationSlot.appendChild(buildLocationStation(stationValue, isCurrent));
      row.appendChild(locationSlot);
      row.appendChild(bridge);
      row.appendChild(routeSlot);
    }
    return row;
  }

  function buildTransferRow(transitionValue) {
    var row = node("li", "transfer-row");
    row.dataset.transitionId = transitionValue.id;
    var track = node("div", "transfer-track" + (transitionValue.type === "saved-link" ? " saved" : ""));
    var label = node("span", "transfer-label");
    label.appendChild(icon(transitionIconName(transitionValue) === "link" ? "link" : "transfer"));
    label.appendChild(node("span", null, transitionDescription(transitionValue)));
    track.appendChild(label);
    row.appendChild(track);
    return row;
  }

  function buildChapterToggle(routeValue, chapter, expanded) {
    var row = node("li", "chapter-row");
    var label = expanded ? "Collapse " : "Show ";
    label += "chapter · " + chapterLabel(chapter);
    var chapterButton = button("chapter-button", label + ". " + chapterSummaryText(routeValue, chapter));
    chapterButton.dataset.chapterId = chapter.id;
    chapterButton.dataset.chapterKey = chapterStateKey(routeValue, chapter);
    chapterButton.dataset.chapterExpanded = expanded ? "true" : "false";
    var chapterIcon = node("span", "chapter-icon");
    chapterIcon.appendChild(icon(expanded ? "chevronDown" : "chevronRight"));
    chapterButton.appendChild(chapterIcon);
    var copy = node("span");
    copy.appendChild(node("strong", null, label));
    copy.appendChild(node("small", null, chapterSummaryText(routeValue, chapter)));
    chapterButton.appendChild(copy);
    chapterButton.appendChild(icon(expanded ? "chevronDown" : "chevronRight"));
    chapterButton.setAttribute("aria-expanded", expanded ? "true" : "false");
    row.appendChild(chapterButton);
    return row;
  }

  function buildChapterPrefixToggle(routeValue, chapter, hiddenCount, expanded) {
    var row = node("li", "chapter-row");
    var prefixLabel = expanded ? "Hide " : "Show ";
    prefixLabel += String(hiddenCount) + " earlier " + chapterLabel(chapter) + " stations";
    var prefixButton = button("chapter-button", prefixLabel);
    prefixButton.dataset.chapterPrefixKey = chapterStateKey(routeValue, chapter);
    prefixButton.dataset.chapterPrefixExpanded = expanded ? "true" : "false";
    var chapterIcon = node("span", "chapter-icon");
    chapterIcon.appendChild(icon(expanded ? "chevronDown" : "chevronRight"));
    prefixButton.appendChild(chapterIcon);
    var copy = node("span");
    copy.appendChild(node("strong", null, prefixLabel));
    copy.appendChild(node("small", null, "The current chapter keeps its latest five stations expanded."));
    prefixButton.appendChild(copy);
    prefixButton.appendChild(icon(expanded ? "chevronDown" : "chevronRight"));
    row.appendChild(prefixButton);
    return row;
  }

  function appendStationSequence(list, routeValue, indices, renderedLastIndex) {
    var lastRenderedIndex = renderedLastIndex;
    indices.forEach(function (index) {
      if (lastRenderedIndex !== null && index === lastRenderedIndex + 1) {
        var previousStation = routeValue.stations[lastRenderedIndex];
        var currentStation = routeValue.stations[index];
        var resumesSavedRail = previousStation.incoming.type === "filesystem" && currentStation.incoming.type === "saved-link";
        var leavesSavedWithoutFolderJunction = currentStation.incoming.type === "filesystem" && previousStation.kind !== "folder";
        if (resumesSavedRail || leavesSavedWithoutFolderJunction) {
          list.appendChild(buildTransferRow(routeValue.transitions[index - 1]));
        }
      }
      list.appendChild(buildStationRow(routeValue, index));
      lastRenderedIndex = index;
    });
    return lastRenderedIndex;
  }

  function buildWeaveList(routeValue) {
    var list = node("ol", "weave-list");
    if (!routeValue.chaptered || routeValue.stationCount <= 8) {
      var allIndices = routeValue.stations.map(function (_, index) { return index; });
      appendStationSequence(list, routeValue, allIndices, null);
      return list;
    }

    var chapters = chaptersForRoute(routeValue);
    var lastRenderedIndex = null;
    chapters.forEach(function (chapter) {
      var expanded = isChapterExpanded(routeValue, chapter);
      list.appendChild(buildChapterToggle(routeValue, chapter, expanded));
      if (!expanded) {
        return;
      }

      var indices = chapter.indices.slice();
      var currentIndex = routeValue.stations.findIndex(function (item) { return item.id === fixture().locator.current.id; });
      var shouldTrimPrefix = chapter.indices.indexOf(currentIndex) !== -1 && chapter.indices.length > 5;
      if (shouldTrimPrefix && !chapterPrefixExpanded(routeValue, chapter)) {
        var hiddenCount = chapter.indices.length - 5;
        list.appendChild(buildChapterPrefixToggle(routeValue, chapter, hiddenCount, false));
        indices = chapter.indices.slice(-5);
      } else if (shouldTrimPrefix) {
        list.appendChild(buildChapterPrefixToggle(routeValue, chapter, chapter.indices.length - 5, true));
      }
      lastRenderedIndex = appendStationSequence(list, routeValue, indices, lastRenderedIndex);
    });
    return list;
  }

  function buildDialog(activeFixture, routeValue) {
    var dialog = node("section", "path-dialog");
    dialog.id = "path-dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "false");
    dialog.setAttribute("aria-labelledby", "path-dialog-title");
    dialog.setAttribute("aria-describedby", "path-dialog-description");

    var header = node("header");
    var title = node("div", "path-title");
    title.appendChild(node("span", null, "Current path"));
    var titleStrong = node("strong", null, "Journey to " + activeFixture.locator.current.label);
    titleStrong.id = "path-dialog-title";
    title.appendChild(titleStrong);
    header.appendChild(title);
    var close = button("close-dialog", "Close path explanation");
    close.appendChild(icon("close"));
    close.addEventListener("click", function () {
      closeDialog("Close control", true);
    });
    header.appendChild(close);
    dialog.appendChild(header);

    var selectorRow = node("div", "route-selector");
    var selectorLabel = node("label");
    selectorLabel.htmlFor = "route-selector";
    selectorLabel.appendChild(node("span", null, "Route explanation"));
    var selector = document.createElement("select");
    selector.id = "route-selector";
    selector.name = "route-selector";
    selector.setAttribute("aria-label", "Choose current path or saved route explanation");
    activeFixture.routes.forEach(function (candidate, index) {
      var option = node("option", null, routeOptionLabel(candidate, index));
      option.value = candidate.id;
      option.selected = candidate.id === routeValue.id;
      selector.appendChild(option);
    });
    var hasAlternatives = activeFixture.routes.length > 1;
    if (!hasAlternatives) {
      selector.disabled = true;
      selector.tabIndex = -1;
    }
    selector.addEventListener("keydown", function (event) {
      if (event.key === "Tab" && event.shiftKey) {
        event.preventDefault();
        close.focus();
      }
    });
    selector.addEventListener("change", function () {
      state.selectedRouteIds[state.fixtureId] = selector.value;
      var selected = selectedRoute();
      renderNavigation({ focusSelector: true, revealCurrent: true });
      setStatus("Showing " + routeOptionLabel(selected, activeFixture.routes.indexOf(selected)) + "; project path unchanged. " + String(selected.stationCount) + " stations; " + String(selected.transitionCount) + " transitions.");
    });
    selectorLabel.appendChild(selector);
    selectorRow.appendChild(selectorLabel);
    var alternativeCount = Math.max(0, activeFixture.routes.length - 1);
    var alternativeLabel = alternativeCount === 0 ? "No saved-route alternatives" : nounCount(alternativeCount, "saved-route alternative", "saved-route alternatives");
    if (activeFixture.alternativesTruncated) {
      alternativeLabel = String(alternativeCount) + "+ saved-route alternatives";
    }
    var selectorMeta = node("small", null, alternativeLabel);
    selectorMeta.id = "path-dialog-description";
    selectorRow.appendChild(selectorMeta);
    dialog.appendChild(selectorRow);

    var scroll = node("div", "path-scroll");
    var laneHeadings = node("div", "lane-headings");
    var locationHeading = node("span");
    locationHeading.appendChild(icon("folder"));
    locationHeading.appendChild(node("span", null, "Filesystem"));
    laneHeadings.appendChild(locationHeading);
    var savedHeading = node("span");
    savedHeading.appendChild(icon("link"));
    savedHeading.appendChild(node("span", null, "Saved links"));
    laneHeadings.appendChild(savedHeading);
    scroll.appendChild(laneHeadings);
    scroll.appendChild(buildWeaveList(routeValue));
    if (routeValue.noSavedPath) {
      var empty = node("div", "unlinked-message");
      empty.appendChild(node("strong", null, "No saved connection path leads here yet."));
      empty.appendChild(node("span", null, "The route control stays available so this note’s filesystem home remains inspectable."));
      scroll.appendChild(empty);
    }
    dialog.appendChild(scroll);

    var footer = node("footer", "path-footer");
    var savedCount = routeValue.transitions.filter(function (item) { return item.type === "saved-link"; }).length;
    var filesystemCount = routeValue.stations.filter(function (item) { return item.kind === "folder" || item.kind === "file"; }).length;
    var counts = nounCount(routeValue.stationCount, "step", "steps") + " · " + nounCount(savedCount, "saved link", "saved links") + " · " + nounCount(filesystemCount, "folder step", "folder steps");
    if (routeValue.truncated) {
      counts += " · more routes omitted";
    }
    footer.appendChild(node("span", "footer-counts", counts));
    var openNewTab = button("footer-action", "Open path explanation in new tab (prototype only)");
    openNewTab.appendChild(node("span", null, "Open in new tab"));
    openNewTab.appendChild(node("span", null, "↗"));
    openNewTab.addEventListener("click", function () {
      setStatus("Prototype only: the path explanation would open in a new tab.");
    });
    footer.appendChild(openNewTab);
    dialog.appendChild(footer);

    dialog.addEventListener("click", function (event) {
      var stationButton = event.target.closest("[data-navigation-kind='station']");
      if (stationButton) {
        var stationId = stationButton.dataset.stationId;
        var stationValue = routeValue.stations.find(function (item) { return item.id === stationId; });
        if (stationValue) {
          var isCurrent = stationButton.getAttribute("aria-current") === "location";
          setStatus(stationStatus(stationValue, isCurrent));
          if (isCurrent) {
            revealCurrentStation();
          }
        }
        return;
      }

      var locationButton = event.target.closest("[data-navigation-kind='location']");
      if (locationButton) {
        var locationStation = routeValue.stations.find(function (item) { return item.id === locationButton.dataset.stationId; });
        if (locationStation) {
          setStatus("Prototype location: opened “" + locationPath(locationStation) + "” for “" + locationStation.label + "”. No workspace action performed.");
        }
        return;
      }

      var chapterButton = event.target.closest("[data-chapter-key]");
      if (chapterButton) {
        var chapterKey = chapterButton.dataset.chapterKey;
        var expanded = chapterButton.dataset.chapterExpanded === "true";
        state.expandedChapters[chapterKey] = !expanded;
        setStatus((expanded ? "Collapsed" : "Expanded") + " " + chapterKey.split(":").pop() + ". Station and transition counts remain unchanged.");
        renderNavigation({ focusChapterKey: chapterKey });
        return;
      }

      var prefixButton = event.target.closest("[data-chapter-prefix-key]");
      if (prefixButton) {
        var prefixKey = prefixButton.dataset.chapterPrefixKey;
        var prefixExpanded = prefixButton.dataset.chapterPrefixExpanded === "true";
        state.expandedChapterPrefixes[prefixKey] = !prefixExpanded;
        setStatus((prefixExpanded ? "Collapsed" : "Expanded") + " earlier stations in the current chapter. The active route is unchanged.");
        renderNavigation({ focusPrefixKey: prefixKey });
      }
    });

    return dialog;
  }

  function buildHistoryPill() {
    var pill = node("div", "history-pill");
    var back = button(null, "Back (prototype status only)");
    back.appendChild(icon("arrowLeft"));
    back.addEventListener("click", function () {
      setStatus("Prototype Back control selected. No workspace history action is performed.");
    });
    var forward = button(null, "Forward (prototype status only)");
    forward.appendChild(icon("arrowRight"));
    forward.addEventListener("click", function () {
      setStatus("Prototype Forward control selected. No workspace history action is performed.");
    });
    pill.appendChild(back);
    pill.appendChild(forward);
    return pill;
  }

  function buildLocator(activeFixture, routeValue) {
    var locator = node("div", "directory-locator legacy-breadcrumb");
    var workspace = button("locator-segment workspace-crumb", "Open workspace “" + activeFixture.locator.workspace.label + "”");
    workspace.appendChild(node("span", "label", activeFixture.locator.workspace.label));
    workspace.addEventListener("click", function () {
      setStatus("Prototype workspace destination selected. No workspace action is performed.");
    });
    locator.appendChild(workspace);
    locator.appendChild(icon("chevronRight", "locator-chevron"));

    var folder = button("locator-segment folder-crumb", "Open folder “" + activeFixture.locator.immediateFolder.label + "”");
    folder.appendChild(node("span", "label", activeFixture.locator.immediateFolder.label));
    folder.addEventListener("click", function () {
      setStatus("Prototype folder destination selected: “" + activeFixture.locator.immediateFolder.label + "”. No workspace action is performed.");
    });
    locator.appendChild(folder);
    locator.appendChild(icon("chevronRight", "locator-chevron"));

    activeFixture.locator.breadcrumbAncestors.forEach(function (ancestor) {
      var ancestorCrumb = button("locator-segment linked-crumb", "Open linked note “" + ancestor.label + "”");
      ancestorCrumb.appendChild(icon("link"));
      ancestorCrumb.appendChild(node("span", "label", ancestor.label));
      ancestorCrumb.addEventListener("click", function () {
        setStatus("Prototype linked note selected: “" + ancestor.label + "”. No workspace action is performed.");
      });
      locator.appendChild(ancestorCrumb);
      locator.appendChild(icon("chevronRight", "locator-chevron ancestor-separator"));
    });

    var current = node("span", "locator-segment current-item", activeFixture.locator.current.label);
    current.title = activeFixture.locator.current.label;
    current.setAttribute("aria-label", "Current item: " + activeFixture.locator.current.label);
    locator.appendChild(current);
    locator.appendChild(icon("chevronRight", "locator-chevron"));
    var page = node("span", "locator-segment current-page", activeFixture.locator.current.pageLabel || "Current page");
    page.title = activeFixture.locator.current.pageLabel || "Current page";
    page.setAttribute("aria-label", "Current page: " + (activeFixture.locator.current.pageLabel || "Current page"));
    locator.appendChild(page);

    var savedLinkCount = routeValue.transitions.filter(function (item) { return item.type === "saved-link"; }).length;
    var trigger = button("route-trigger legacy-route-trigger", "Open current path, " + nounCount(routeValue.stationCount, "step", "steps") + ", " + nounCount(savedLinkCount, "saved link", "saved links"));
    trigger.id = "route-trigger";
    trigger.setAttribute("aria-haspopup", "dialog");
    trigger.setAttribute("aria-controls", "path-dialog");
    trigger.setAttribute("aria-expanded", state.open ? "true" : "false");
    trigger.appendChild(icon("tree"));
    trigger.appendChild(node("span", "route-count", String(savedLinkCount)));
    trigger.dataset.savedRouteCount = String(activeFixture.candidateCount);
    trigger.addEventListener("click", function (event) {
      if (state.open) {
        closeDialog("Route control", true);
      } else {
        openDialog(event.detail === 0);
      }
    });
    locator.appendChild(trigger);
    return locator;
  }

  function revealCurrentStation() {
    var dialog = document.getElementById("path-dialog");
    if (!dialog) {
      return;
    }
    var currentRow = dialog.querySelector(".weave-station[data-current='true']");
    if (!currentRow) {
      return;
    }
    currentRow.dataset.revealed = "true";
    try {
      currentRow.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "auto" });
    } catch (error) {
      try {
        currentRow.scrollIntoView();
      } catch (ignored) {
        // The prototype remains usable in DOM-only review environments.
      }
    }
    setStatus("Current station revealed: “" + fixture().locator.current.label + "”. " + String(selectedRoute().stationCount) + " stations · " + String(selectedRoute().transitionCount) + " transitions.");
  }

  function focusAfterRender(options) {
    var settings = options || {};
    var target = null;
    if (settings.focusSelector) {
      target = document.getElementById("route-selector");
    } else if (settings.focusChapterKey) {
      target = document.querySelector("[data-chapter-key='" + settings.focusChapterKey + "']");
    } else if (settings.focusPrefixKey) {
      target = document.querySelector("[data-chapter-prefix-key='" + settings.focusPrefixKey + "']");
    } else if (settings.focusCurrent) {
      target = document.querySelector(".weave-station[data-current='true'] [data-navigation-kind='station']");
    }
    if (target && !target.disabled) {
      target.focus();
    }
    if (settings.revealCurrent) {
      revealCurrentStation();
    }
  }

  function renderNavigation(options) {
    var settings = options || {};
    var activeFixture = fixture();
    var routeValue = selectedRoute();
    var activeProjectRoute = activeFixture.routes[0];
    navigationRoot.textContent = "";
    var shell = node("div", "navigation-shell");
    var cluster = node("div", "navigation-cluster");
    cluster.appendChild(buildLocator(activeFixture, activeProjectRoute));
    if (state.open) {
      cluster.appendChild(buildDialog(activeFixture, routeValue));
    }
    shell.appendChild(cluster);
    navigationRoot.appendChild(shell);
    if (settings.focusSelector || settings.focusChapterKey || settings.focusPrefixKey || settings.focusCurrent || settings.revealCurrent) {
      focusAfterRender(settings);
    }
  }

  function openDialog(keyboardOpen) {
    state.open = true;
    var activeFixture = fixture();
    var routeValue = selectedRoute();
    renderNavigation({ focusSelector: keyboardOpen && activeFixture.routes.length > 1, focusCurrent: keyboardOpen && activeFixture.routes.length <= 1, revealCurrent: true });
    if (!keyboardOpen) {
      setStatus("Path opened. Current station revealed: “" + activeFixture.locator.current.label + "”. " + String(routeValue.stationCount) + " stations · " + String(routeValue.transitionCount) + " transitions.");
    }
  }

  function closeDialog(reason, restoreFocus) {
    if (!state.open) {
      return;
    }
    state.open = false;
    renderNavigation();
    if (restoreFocus) {
      var trigger = document.getElementById("route-trigger");
      if (trigger) {
        trigger.focus();
      }
    }
    setStatus("Path closed by " + reason + (restoreFocus ? "; focus restored to the route trigger." : "."));
  }

  function loadFixture(fixtureId) {
    if (!FIXTURES[fixtureId]) {
      return;
    }
    state.fixtureId = fixtureId;
    state.expandedChapters = Object.create(null);
    state.expandedChapterPrefixes = Object.create(null);
    var activeFixture = fixture();
    fixturePicker.value = fixtureId;
    stageTitle.textContent = activeFixture.locator.current.label;
    renderNavigation({ revealCurrent: true });
    setStatus(activeFixture.primaryStatus + " " + activeFixture.description);
  }

  fixturePicker.addEventListener("change", function () {
    loadFixture(fixturePicker.value);
  });

  narrowToggle.addEventListener("change", function () {
    state.narrow = narrowToggle.checked;
    preview.classList.toggle("preview--narrow", state.narrow);
    setStatus((state.narrow ? "Narrow frame enabled" : "Desktop frame enabled") + ". The same stable station IDs and transition semantics are rendered responsively.");
  });

  document.addEventListener("click", function (event) {
    if (!state.open) {
      return;
    }
    if (event.target.closest(".path-dialog") || event.target.closest("#route-trigger") || event.target.closest(".review-controls")) {
      return;
    }
    closeDialog("outside click", false);
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && state.open) {
      event.preventDefault();
      event.stopPropagation();
      closeDialog("Escape", true);
    }
  }, true);

  preview.classList.toggle("preview--narrow", false);
  fixturePicker.value = state.fixtureId;
  narrowToggle.checked = false;
  stageTitle.textContent = fixture().locator.current.label;
  renderNavigation({ revealCurrent: true });
  setStatus("Review fixture only; no workspace actions are performed.");
})();
