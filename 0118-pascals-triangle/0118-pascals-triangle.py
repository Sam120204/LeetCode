class Solution:
    def generate(self, numRows: int) -> list[list[int]]:
        res = []
        cur_row = [1]
        count = 0
        
        while count < numRows:
            res.append(cur_row)
            
            # 1. Start a fresh list so res isn't mutated
            next_row = [1]
            
            # 2. Calculate all middle values
            for i in range(1, len(cur_row)):
                next_row.append(cur_row[i - 1] + cur_row[i])
                
            # 3. Add the trailing 1 at the end
            next_row.append(1)
            
            cur_row = next_row
            count += 1
            
        return res
