const scenarios = [
  {
    "id": "keel",
    "name": "keel",
    "model": "Recovery",
    "headline": "Can a retry charge twice?",
    "lead": "Pick when the worker stops. Crash it, then restart it to see what happens to the simulated order.",
    "test": "https://github.com/sudhanshu1402/keel/blob/1221c142d94919275a99a623e8c5dcb0840f7895/tests/recovery.test.ts#L43-L81",
    "art": [
      ".......##......",
      ".....##..##....",
      "...##......##..",
      ".##....##....##",
      "##...##..##..##",
      "#..##......##.#",
      "#.#..##..##...#",
      "#.##...##.....#",
      "#......##.....#",
      "#......##.....#",
      "#......##.....#",
      "#......##.....#",
      ".##....##...##.",
      "...##..##.##...",
      ".....######...."
    ],
    "keys": [
      "Crash worker",
      "Restart"
    ],
    "states": [
      {
        "title": "Charge saved",
        "sub": "1 charge · 0 shipments",
        "note": "The worker saved the charge. Crash it before shipping.",
        "left": 1,
        "right": null,
        "tone": "idle"
      },
      {
        "title": "Worker stopped",
        "sub": "1 charge · 0 shipments",
        "note": "The saved step is still on disk. Restart the worker.",
        "left": null,
        "right": 2,
        "tone": "alert"
      },
      {
        "title": "Order shipped",
        "sub": "1 charge · 1 shipment",
        "note": "The new worker picks up at shipping. The mock charge ran only once.",
        "left": null,
        "right": null,
        "tone": "ok"
      }
    ],
    "frames": [
      0,
      1,
      2
    ]
  },
  {
    "id": "receipts",
    "name": "receipts",
    "model": "Claim check",
    "headline": "Did the tests really pass?",
    "lead": "The agent says “Tests pass.” Change the actual result of npm test and see what the transcript supports.",
    "test": "https://github.com/sudhanshu1402/receipts/blob/69fa49856be35d8e677b4e25b1888f0d342f8b5a/tests/analyze.test.js#L12-L41",
    "keys": [
      "Exit 1",
      "Exit 0"
    ],
    "states": [
      {
        "title": "“Tests pass”",
        "sub": "npm test · choose exit",
        "note": "Choose Fail or Pass to print a verdict.",
        "left": 1,
        "right": 2,
        "tone": "idle"
      },
      {
        "title": "Claim blocked",
        "sub": "npm test · exit 1",
        "note": "The command failed. The pass claim contradicts the transcript.",
        "left": null,
        "right": 2,
        "tone": "alert"
      },
      {
        "title": "Claim backed",
        "sub": "npm test · exit 0",
        "note": "The command succeeded. The transcript supports the claim.",
        "left": 1,
        "right": null,
        "tone": "ok"
      }
    ],
    "frames": [
      0,
      1,
      2
    ]
  },
  {
    "id": "nocap",
    "name": "nocap",
    "model": "Permission",
    "headline": "Would you let this run?",
    "lead": "An agent wants to delete the build folder. Inspect the request, then choose whether to allow it. No command runs.",
    "test": "https://github.com/sudhanshu1402/nocap/blob/89e4fe39a0f5223b13d8d346af2209e5fb4338f2/test/riskClassifier.test.ts#L26-L30",
    "keys": [
      "Deny",
      "Allow"
    ],
    "states": [
      {
        "title": "Delete ./build?",
        "sub": "Agent requests folder removal",
        "note": "This would delete a directory and its contents. The agent is waiting for you.",
        "left": 1,
        "right": 2,
        "tone": "idle"
      },
      {
        "title": "Denied",
        "sub": "No files touched",
        "note": "You declined the request. No files were touched.",
        "left": null,
        "right": null,
        "tone": "ok"
      },
      {
        "title": "Approved",
        "sub": "Simulation only · no files touched",
        "note": "You approved the example. The simulator never executes shell commands.",
        "left": null,
        "right": null,
        "tone": "alert"
      }
    ],
    "frames": [
      0,
      1
    ]
  },
  {
    "id": "distributed-queue-engine",
    "name": "BullMQ",
    "model": "Retry delay",
    "headline": "When does a job give up?",
    "lead": "Simulate a failed email delivery. Advance the retry clock or let the next attempt succeed. No email is sent.",
    "test": "https://github.com/sudhanshu1402/distributed-queue-engine/blob/2dce5fd44e0e81e858e9a8fc06e15b646e6e68cc/src/__tests__/producer.test.ts#L39-L46",
    "keys": [
      "Fail send",
      "Deliver"
    ],
    "states": [
      {
        "title": "Attempt 1 of 3",
        "sub": "Elapsed · 0 s",
        "note": "Simulate a delivery failure or let the first attempt succeed.",
        "left": 1,
        "right": 4,
        "tone": "idle"
      },
      {
        "title": "Retry in 5 s",
        "sub": "1 of 3 failed",
        "note": "The next press skips five seconds and runs attempt two.",
        "left": 2,
        "right": 5,
        "tone": "alert"
      },
      {
        "title": "Retry in 10 s",
        "sub": "2 of 3 failed",
        "note": "The delay doubled. The next press runs the final attempt.",
        "left": 3,
        "right": 6,
        "tone": "alert"
      },
      {
        "title": "Job failed",
        "sub": "3 attempts · 15 s",
        "note": "The third failure exhausts the retry budget. No fourth attempt runs.",
        "left": null,
        "right": null,
        "tone": "alert"
      },
      {
        "title": "Delivered",
        "sub": "1 attempt · 0 s",
        "note": "The first attempt succeeded. No retry was needed.",
        "left": null,
        "right": null,
        "tone": "ok"
      },
      {
        "title": "Delivered",
        "sub": "2 attempts · 5 s",
        "note": "The first retry succeeded after five simulated seconds.",
        "left": null,
        "right": null,
        "tone": "ok"
      },
      {
        "title": "Delivered",
        "sub": "3 attempts · 15 s",
        "note": "The final retry succeeded after five plus ten simulated seconds.",
        "left": null,
        "right": null,
        "tone": "ok"
      }
    ],
    "frames": [
      0,
      1,
      2,
      6
    ]
  },
  {
    "id": "enterprise-auth-stack",
    "name": "SAML",
    "model": "Role mapping",
    "headline": "Which role does a user get?",
    "lead": "The identity provider sends a list of groups at sign-in. Toggle the Admin group to see the role on the badge.",
    "test": "https://github.com/sudhanshu1402/enterprise-auth-stack/blob/2b2de0b40051ad0670f2a1dd7625d41b90278cfa/tests/saml.test.ts#L55-L68",
    "keys": [
      "Users only",
      "Add Admin"
    ],
    "states": [
      {
        "title": "Sign-in groups",
        "sub": "SAML · choose groups",
        "note": "Compare a Users-only assertion with one that also contains Admin.",
        "left": 1,
        "right": 2,
        "tone": "idle"
      },
      {
        "title": "Role · member",
        "sub": "Groups · Users",
        "note": "Admin is absent. The mapper falls back to the member role.",
        "left": null,
        "right": 2,
        "tone": "idle"
      },
      {
        "title": "Role · admin",
        "sub": "Users + Admin",
        "note": "The Admin group maps to the admin role in this example.",
        "left": 1,
        "right": null,
        "tone": "ok"
      }
    ],
    "frames": [
      0,
      1,
      2
    ]
  },
  {
    "id": "multi-region-mongo-patterns",
    "name": "MongoDB",
    "model": "Residency",
    "headline": "Where can this record go?",
    "lead": "The tenant belongs in the EU. Choose a region for a new user and see the write check before anything reaches storage.",
    "test": "https://github.com/sudhanshu1402/multi-region-mongo-patterns/blob/37b428e1df7c4aee43db2fb1e1871acaa949c8c3/tests/residency.test.ts#L7-L34",
    "keys": [
      "Write USA",
      "Write EU"
    ],
    "states": [
      {
        "title": "EU tenant",
        "sub": "Choose user region",
        "note": "Choose a matching or mismatched user region.",
        "left": 1,
        "right": 2,
        "tone": "idle"
      },
      {
        "title": "409 Conflict",
        "sub": "EU tenant · USA user",
        "note": "The user region differs from the tenant region. The guard rejects the write.",
        "left": null,
        "right": 2,
        "tone": "alert"
      },
      {
        "title": "Write allowed",
        "sub": "EU tenant · EU user",
        "note": "The regions match. This models the application check only. No database is contacted.",
        "left": 1,
        "right": null,
        "tone": "ok"
      }
    ],
    "frames": [
      0,
      1,
      2
    ]
  },
  {
    "id": "otel-sdk-node",
    "name": "Pino",
    "model": "Trace context",
    "headline": "Can you trace this log?",
    "lead": "Switch the active span on and off. Follow the log entry back to its request using the trace and span IDs.",
    "test": "https://github.com/sudhanshu1402/otel-sdk-node/blob/fb2fef6f230755dc6bc3be7d88a9b88390c350dc/tests/trace-format.test.ts#L10-L44",
    "keys": [
      "No span",
      "With span"
    ],
    "states": [
      {
        "title": "Log event",
        "sub": "msg · hi",
        "note": "Choose whether the logger has an active span.",
        "left": 1,
        "right": 2,
        "tone": "idle"
      },
      {
        "title": "Plain log",
        "sub": "msg · hi",
        "note": "Without an active span the original log stays unchanged.",
        "left": null,
        "right": 2,
        "tone": "idle"
      },
      {
        "title": "Trace linked",
        "sub": "aaaa / bbbb",
        "note": "The example adds trace_id aaaa, span_id bbbb and trace_flags 1 to the same message.",
        "left": 1,
        "right": null,
        "tone": "ok"
      }
    ],
    "frames": [
      0,
      1,
      2
    ]
  },
  {
    "id": "llm-assessment-pipeline",
    "name": "Zod",
    "model": "Validation",
    "headline": "Which output gets stored?",
    "lead": "This schema checks that exactly one answer is marked correct. Edit the model’s answer key and watch the validation result.",
    "test": "https://github.com/sudhanshu1402/llm-assessment-pipeline/blob/b9bf12bdcba8a957b413bf7ddb754537c8a51425/tests/schema.test.ts#L130-L149",
    "keys": [
      "Two correct",
      "One correct"
    ],
    "states": [
      {
        "title": "4 options",
        "sub": "Set correct answers",
        "note": "All other fields are valid. Change only the number of correct options.",
        "left": 1,
        "right": 2,
        "tone": "idle"
      },
      {
        "title": "Rejected",
        "sub": "2 correct out of 4",
        "note": "The question fails validation. Leave exactly one option marked.",
        "left": null,
        "right": 2,
        "tone": "alert"
      },
      {
        "title": "Accepted",
        "sub": "1 correct out of 4",
        "note": "One option is marked. The answer key passes this rule. This checks the structure, not whether the answer is true.",
        "left": 1,
        "right": null,
        "tone": "ok"
      }
    ],
    "frames": [
      0,
      1,
      2
    ]
  }
];
