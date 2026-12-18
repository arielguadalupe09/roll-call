// Content of the /help page. **Double asterisks** mark the names of buttons,
// menus and fields -- they must match the screen's own labels, so update the
// steps here whenever one of those is renamed.
export type Tutorial = {
  id: string;
  title: string;
  summary: string;
  // Only for pages that exist without choosing a class first.
  link?: { href: string; label: string };
  // Files in public/tutorials (<file>.mp4 + <file>.jpg poster). `start` is the
  // second this topic begins at, for videos that cover several topics.
  video?: { file: string; length: string; start?: number };
  steps: string[];
  tips?: string[];
};

export type TutorialGroup = { title: string; tutorials: Tutorial[] };

export const TUTORIAL_GROUPS: TutorialGroup[] = [
  {
    title: "Getting started",
    tutorials: [
      {
        id: "dashboard",
        title: "Read your dashboard",
        summary: "Every class at a glance, and who needs your attention.",
        link: { href: "/dashboard", label: "Open Dashboard" },
        video: { file: "dashboard-and-analytics", length: "1:54" },
        steps: [
          "Sign in. You land on **Dashboard**.",
          "Check the cards at the top for classes, students, average attendance and **Needs attention**.",
          "Point at a bar in **Attendance trend** to see that week.",
          "Open **Insights** to see which classes have students below 75% attendance.",
          "Open a class from **Classes** in the side menu to see its own attendance and who is falling behind.",
        ],
        tips: ["You can also ask Tarsi, the button with the tarsier at the bottom right."],
      },
      {
        id: "add-class",
        title: "Add a class",
        summary: "Create one class per subject and section.",
        link: { href: "/dashboard", label: "Open Dashboard" },
        video: { file: "add-class-and-students", length: "1:00" },
        steps: [
          "Open **Dashboard**.",
          "At the top right, type the name in the **Add class** box, for example “BS Info Tech 1A”.",
          "New semester, same subject? Pick last semester's class in **Copy setup from** to bring over its subject, class record info and grading setup.",
          "Click **Add class**.",
          "Open the class from **Classes** in the side menu.",
          "Click **Add subject**, type the subject's full name, then click **Save**.",
          "Open **Class record info (for Excel export)**, fill it in and click **Save class record info**. It becomes the header of your exported class record.",
        ],
        tips: ["Semester over? Click **Archive** on the class. It leaves your lists, and you can unarchive it from the Dashboard anytime."],
      },
      {
        id: "add-students",
        title: "Add students",
        summary: "Type them in one by one, or import the class list.",
        link: { href: "/dashboard", label: "Open Dashboard" },
        video: { file: "add-class-and-students", length: "1:00", start: 29 },
        steps: [
          "Open the class from **Classes** in the side menu.",
          "For one student: type the name as **Lastname, Firstname M.I.**, add the student number if you have it, and click **Add student**.",
          "For a whole class: click **Import**, choose **Students**, and pick your Excel or CSV class list.",
          "Click **Show** on the Students section to check the list. Use the **Edit** icon to fix a name or add an email.",
        ],
        tips: [
          "A student with a student number uses one QR code for every subject, with every teacher.",
          "Already have the students? **Import** can also add **Emails** or **Student numbers** from Excel or Word.",
        ],
      },
      {
        id: "add-schedule",
        title: "Add your schedule",
        summary: "Build your weekly timetable, then print or share it.",
        link: { href: "/schedule", label: "Open Schedule" },
        video: { file: "add-schedule", length: "1:02" },
        steps: [
          "Open **Schedule** and check the **School year** and **Semester**.",
          "Fill in **Subject code**, **Section** and **Room**.",
          "Choose the **Day**, **Start** and **End** time.",
          "Click **Add class**. It appears in the timetable below.",
          "Repeat for each meeting. A subject that meets twice a week needs two entries.",
          "Click **Save PDF** or **Print** when you're done.",
        ],
        tips: [
          "The timetable covers Monday to Friday, 7:00 AM to 6:00 PM. Start on the hour or half hour, or the class won't appear in it.",
          "To let a colleague view it, choose them under **Share my schedule (view-only)** and click **Share**.",
          "This is your timetable only. It doesn't create the class itself; see “Add a class”.",
        ],
      },
    ],
  },
  {
    title: "Attendance",
    tutorials: [
      {
        id: "print-qr",
        title: "Print QR codes",
        summary: "One card per student, for scanning and the student portal.",
        video: { file: "attendance-and-qr", length: "1:49" },
        steps: [
          "Open the class, then choose **Attendance → Print QR** in the top menu.",
          "Choose the **Paper size**.",
          "Click **Print this sheet**, then cut out the cards.",
        ],
        tips: ["Only need a few? Tick the students in the class list and click **Print QR for selected**."],
      },
      {
        id: "scan-attendance",
        title: "Scan attendance",
        summary: "You scan each student's QR card.",
        video: { file: "attendance-and-qr", length: "1:49", start: 32 },
        steps: [
          "Open the class, then choose **Attendance → Scan** in the top menu.",
          "Keep **Attendance** selected, pick a status such as Present or Late, and check the **Date**.",
          "Click **Start camera** and allow the camera if asked.",
          "Scan each student's card. Their name appears when it's recorded.",
          "Click **Stop camera** when you're done.",
        ],
        tips: ["Using a USB or Bluetooth scanner? Click the scanner box and scan. No camera needed."],
      },
      {
        id: "self-check-in",
        title: "Let students check in",
        summary: "Students mark themselves present from their phones.",
        video: { file: "attendance-and-qr", length: "1:49", start: 19 },
        steps: [
          "Open the class, then choose **Attendance → Self Check-In** in the top menu.",
          "Check the **Date** and click **Start session**.",
          "Students open the student portal on their phones and scan their card or enter their student number or code.",
          "Watch the count go up. Open **Not yet checked in** to see who is missing.",
          "Click **End session** when everyone is in.",
        ],
        tips: ["Ending the session doesn't mark anyone absent. Do that by hand, as below."],
      },
      {
        id: "manual-attendance",
        title: "Mark attendance by hand",
        summary: "Record absences, fix mistakes, or do the whole class.",
        video: { file: "attendance-and-qr", length: "1:49", start: 65 },
        steps: [
          "Open the class, then choose **Attendance → Attendance** in the top menu.",
          "Pick the **Date**.",
          "Click a status beside each student who was absent, late or excused. It saves right away.",
          "If everyone else was there, click **Mark remaining as Present**.",
          "To see all dates or click **Export CSV**, go to **Attendance → Records**.",
        ],
      },
      {
        id: "attendance-integrity",
        title: "Keep attendance honest",
        summary: "Absence warnings, excuse letters, and a room code for self check-in.",
        video: { file: "attendance-integrity", length: "0:48" },
        steps: [
          "Open the class. **Class Analytics** lists students under **Failure due to absences**: **FA** means they're over the limit, **1 more = FA** means one more absence puts them over.",
          "Beside a **1 more = FA** student with an email, click **Remind** to send them a reminder. It never includes grades.",
          "Students send excuse letters from **Attendance history** in the student portal (**Send excuse** beside an absence), with an optional photo or PDF.",
          "Open **Attendance → Attendance**. Under **Excuse Letters**, read each one and click **Approve** (that day becomes Excused) or **Decline**.",
          "For self check-in, tick **Require room code** before or after you click **Start session**. Students also enter the 6-digit code on your screen, which changes every 30 seconds.",
          "Click **Show on projector** to show the code full screen. Students can also scan its QR.",
        ],
        tips: ["Students you scan yourself are never asked for the room code."],
      },
    ],
  },
  {
    title: "Grades and exams",
    tutorials: [
      {
        id: "grading-setup",
        title: "Set up grading",
        summary: "Do this once per class, before entering scores.",
        link: { href: "/gradebook", label: "Open Gradebook" },
        video: { file: "grading-setup", length: "1:12" },
        steps: [
          "Open **Gradebook**, click **Open gradebook** on the class, then open the **Setup** tab.",
          "Choose the **Program type** and **Course type**. If **Use DHVSU percentages** appears, click it to fill in the standard weights.",
          "Check the **Midterm** and **Finals** weights. They must add up to 100%.",
          "Name each Class Standing criterion and set its weight. The criteria **Total** must also be 100%.",
          "Set **Midterm ends on**, so attendance counts toward the right term.",
          "Click **Save configuration**.",
        ],
        tips: ["A missing score counts as 0, and so does a criterion with no items yet."],
      },
      {
        id: "add-scores",
        title: "Add a quiz or activity",
        summary: "Record scores from paper or in-class work.",
        link: { href: "/gradebook", label: "Open Gradebook" },
        video: { file: "gradebook-and-export", length: "1:43" },
        steps: [
          "Open the class's gradebook and choose a criterion under **Class Standing**, such as Quizzes.",
          "Type the title, **Max score** and **Period**, then click the **Add** button.",
          "Click **Enter scores** on the new item.",
          "Type the scores, paste a column from Excel into the first box, or upload a file.",
          "Click **Save all**.",
        ],
        tips: ["Everyone got the same score? Use **Same score for everyone**, then **Save all**."],
      },
      {
        id: "paper-exam",
        title: "Add a major exam (paper)",
        summary: "Enter scores, or check bubble sheets with your phone.",
        link: { href: "/gradebook", label: "Open Gradebook" },
        video: { file: "answer-sheets-and-item-analysis", length: "1:50" },
        steps: [
          "Open the class's gradebook and choose **Major Exam**.",
          "Pick the exam, for example Midterm written.",
          "Type how many points it's worth and click **Set up this exam**.",
          "Already checked the papers? Stay on **Scores**, type them in and click **Save all**. You're done.",
          "To use bubble sheets, open **Bubble sheets** and set the number of items and the answer key.",
          "Click **Print answer sheets** and print at 100% scale, not “fit to page”.",
          "After the exam, open the same page on your phone and click **Scan with phone**. Each saved paper's score is recorded for you.",
          "Open **Results** to see who is below passing and which items to reteach.",
        ],
      },
      {
        id: "online-exam",
        title: "Add an online quiz or exam",
        summary: "Students answer it in the student portal.",
        link: { href: "/gradebook", label: "Open Gradebook" },
        video: { file: "add-exam", length: "1:32", start: 21 },
        steps: [
          "Open the class's gradebook and choose **Major Exam**, or the quiz, written or laboratory criterion under **Class Standing**.",
          "Scroll down to the **Online** section and type the title.",
          "Choose the **Period**. Quizzes and major exams also need a **Duration (min)**. **Opens** and **Closes** are optional.",
          "Optional: click **Choose questions file** to upload questions from Word, PDF or text.",
          "Click **Add exam**. It starts as a draft.",
          "Click **Edit questions**. Review the uploaded questions and add them, or type each one and click **Add question**.",
          "Click **Preview** to check it, then click **Publish**. Students can't see it until you do.",
          "Afterwards, click **View results**. Essay and file upload answers need your own grading there.",
        ],
      },
      {
        id: "exam-violations",
        title: "Review exam violations",
        summary: "See who switched tabs, tried to paste or left fullscreen.",
        link: { href: "/gradebook", label: "Open Gradebook" },
        video: { file: "exam-violation-detection", length: "1:00" },
        steps: [
          "Open the class's gradebook and go to the tab with the online quiz or exam.",
          "Click **View results** on the exam.",
          "Look at the **Violations** column. A red label such as **3 flagged** means something was detected.",
          "Click the label to see what happened and when.",
          "Click **View snapshots** and choose one to open the webcam picture from that moment.",
        ],
        tips: [
          "Snapshots need the student's camera. If they don't allow it, violations are still flagged, without pictures.",
          "A flag is a reason to check, not proof of cheating. A pop-up or notification can also take a student off the exam page.",
        ],
      },
      {
        id: "release-grades",
        title: "Release grades and export",
        summary: "Students see a term grade only after you release it.",
        link: { href: "/gradebook", label: "Open Gradebook" },
        video: { file: "gradebook-and-export", length: "1:43", start: 62 },
        steps: [
          "Open the class's gradebook. It starts on **Overview**.",
          "Choose the term under **Show** and check the grades. Type any extra points in the **Adjustments** column.",
          "Click **Release Midterm grades** (or Finals) and confirm. Students with an email on file are told it's posted; the email never shows the grade.",
          "For one student only, click **Release** at the end of their row.",
          "Click **Export Class Record (.xlsx)** to download the official class record.",
        ],
        tips: ["Released too early? Click **Undo** beside the released term to hide the grades again. Emails already sent can't be taken back."],
      },
    ],
  },
  {
    title: "Communication",
    tutorials: [
      {
        id: "zoom",
        title: "Use Zoom for a class",
        summary: "Give students a Join Class button, and take attendance from who joined.",
        video: { file: "zoom-classes", length: "0:48" },
        steps: [
          "Open the class. In the **Zoom** card, click **Connect Zoom** once and approve GAINS in Zoom (or connect from your **Profile**).",
          "Click **Create Zoom meeting** to make the class's meeting in your Zoom account, or **Paste a link** to use a meeting you already have.",
          "Students now see **Join Class on Zoom** in their portal, and you see **Join Zoom** on your phone's Today view.",
          "After a Zoom class, open the class's **Attendance** page and open **Take attendance from Zoom**.",
          "Pick the date, set **Late after (minutes)**, and click **Check Zoom**.",
          "Check the list (each student shows how they were found in Zoom and when they joined), change any status, then click **Save attendance**.",
        ],
        tips: [
          "Attendance from Zoom only works for meetings created with **Create Zoom meeting**, not pasted links.",
          "Students are matched by school email first, then student number, then name. Ask students to join with their real name.",
          "Zoom's report is ready a few minutes after the meeting ends.",
          "GAINS only sees your own meetings. You can disconnect Zoom any time in your **Profile**.",
        ],
      },
      {
        id: "messages",
        title: "Message other teachers",
        summary: "Private chats and group chats between teachers.",
        link: { href: "/messages", label: "Open Messages" },
        video: { file: "messages-and-announcements", length: "1:03" },
        steps: [
          "Open **Messages** and click **+ New Message**.",
          "Search in **Find teachers...** and tick one name, or several for a group.",
          "For a group, type a name in **Name this group...**.",
          "Click **Start chat** or **Create group**.",
          "Type your message and click **Send**, or press Enter.",
          "To react, point at a message, or press and hold it on a phone, and choose an emoji.",
        ],
        tips: ["Messages is for teachers only. To reach students, post an announcement."],
      },
      {
        id: "announcements",
        title: "Post to your students",
        summary: "Announcements, materials, lectures and assignments.",
        video: { file: "messages-and-announcements", length: "1:03", start: 43 },
        steps: [
          "Open the class, then choose **Classroom → Announcements** in the top menu.",
          "Type a title and your message, then click **Post announcement**. Students see it in the student portal.",
          "To share a link to a file or website, use **Classroom → Materials** and click **Add material**.",
          "To share a video, use **Classroom → Lectures**. Upload, record or link it, then click **Post lecture**.",
          "To collect work, use **Gradebook → Assignments**. Set the due date, choose the classes and students, and click **Add assignment**.",
        ],
        tips: ["Assignments don't count toward the grade. To grade the work, add it as an activity under **Class Standing**."],
      },
      {
        id: "student-portal",
        title: "Show students the portal",
        summary: "Where students check in, take exams and see grades.",
        link: { href: "/student", label: "Open student portal" },
        video: { file: "attendance-and-qr", length: "1:49", start: 82 },
        steps: [
          "Give students your GAINS web address with **/student** at the end.",
          "They scan their QR card, or tap **Type it instead** and enter their student number or code.",
          "A student with several subjects picks one.",
          "If you have a check-in session open, opening the portal also marks them present.",
        ],
        tips: ["If a student sees a message about a different device, they can tap **Continue anyway**."],
      },
    ],
  },
];
