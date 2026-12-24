# automations/

`broken-to-being-fixed.json` sets a tool's Status to Being Fixed when its Condition becomes Broken.

It imports unfinished and off. Some of its settings have no documented JSON form, so set them in Taskade:

1. Trigger "Task Custom Field Updated": Project = Tool Shelf, Field = Condition, Only when value becomes = Broken.
2. Action "Update Custom Fields": Project = Tool Shelf, Task ID = the task from the trigger (insert it with @), Status = Being Fixed. Do not set any other field.
3. Turn it on. Change one tool to Broken and check that its Status changes. Change it to Worn and check that nothing else happens. Then put the row back.

If Taskade does not load the steps, delete them and add the same two steps by hand.
