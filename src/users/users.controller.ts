import { Body, Controller, Delete, ForbiddenException, Get, Header, Param, ParseIntPipe, Patch, Request } from '@nestjs/common';
import { AuthenticatedRequest } from '../common/authenticated-request';
import { DeleteUserDto } from './dto/delete-user.dto';
import { UsersService } from './users.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { ProfileVisibilityDto } from '../common/dto/visibility.dto';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  private assertSelf(requestUserId: number, requestedId: number): void {
    if (requestUserId !== requestedId) throw new ForbiddenException('Você não pode acessar outra conta.');
  }

  @Header('Cache-Control','no-store')
  @Get('me/export') export(@Request() req:AuthenticatedRequest){return this.usersService.exportOwn(req.user.id);}
  @Get(':id')
  findOne(@Request() req: AuthenticatedRequest, @Param('id', ParseIntPipe) id: number) {
    this.assertSelf(req.user.id, id);
    return this.usersService.findOne(id);
  }

  @Patch('me/privacy')
  setPrivacy(@Request() req: AuthenticatedRequest, @Body() dto: ProfileVisibilityDto) {
    return this.usersService.setPrivacy(req.user.id, dto.publicProfile);
  }

  @Patch(':id')
  update(@Request() req: AuthenticatedRequest, @Param('id', ParseIntPipe) id: number, @Body() dto: UpdateUserDto) {
    this.assertSelf(req.user.id, id);
    return this.usersService.update(id, dto);
  }

  @Delete(':id')
  remove(@Request() req: AuthenticatedRequest, @Param('id', ParseIntPipe) id: number,@Body() dto:DeleteUserDto) {
    this.assertSelf(req.user.id, id);
    return this.usersService.remove(id,dto.currentPassword);
  }
}
