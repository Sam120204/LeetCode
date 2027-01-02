class Solution:
    def isValid(self, s: str) -> bool:
        parentheses = {"[":"]", "{":"}", "(":")"}
        stack = []
        for i in s:
            if i in parentheses:
                stack.append(i)
            else:
                if not stack:
                    return False
                if parentheses[stack[-1]] != i:
                    return False
                stack.pop()

        return len(stack) == 0